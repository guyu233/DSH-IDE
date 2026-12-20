/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken, CancellationTokenSource } from '../../../../../base/common/cancellation.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { ICodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { Position } from '../../../../../editor/common/core/position.js';
import { Range } from '../../../../../editor/common/core/range.js';
import { InlineCompletionContext, InlineCompletions, InlineCompletionsProvider } from '../../../../../editor/common/languages.js';
import { ITextModel } from '../../../../../editor/common/model.js';
import { ILanguageFeaturesService } from '../../../../../editor/common/services/languageFeatures.js';
import { localize } from '../../../../../nls.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IDshEditorAiService, editorAiErrorCode } from '../../../../services/dshEditorAi/common/dshEditorAi.js';
import { relativePathLabel } from '../capabilities/dshIdeContext.js';

Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerConfiguration({
	id: 'dsh',
	title: localize('dsh.config', 'DSH'),
	type: 'object',
	properties: {
		'dsh.editor.tabCompletion.enabled': {
			type: 'boolean',
			default: true,
			description: localize('dsh.editor.tabCompletion.enabled', 'Enable DSH Tab ghost-text completions (uses the DSH-IDE Tab model slot via ctx.llm).'),
		},
		// G6 / M4: Cursor-like multi-line Tab ghost (default off preserves prior single-line latency).
		'dsh.editor.tabCompletion.allowMultiline': {
			type: 'boolean',
			default: false,
			description: localize('dsh.editor.tabCompletion.allowMultiline', 'Allow multi-line DSH Tab ghost-text completions (when off, Tab settles on the first line).'),
		},
	},
});

const PREFIX_LINES = 80;
const SUFFIX_LINES = 40;
const MAX_COMPLETION_TOKENS = 192;
const CACHE_LIMIT = 24;
const CACHE_TTL_MS = 20_000;

type CacheEntry = { readonly text: string; readonly at: number };

class DshInlineCompletionsProvider implements InlineCompletionsProvider {
	readonly displayName = localize('dsh.tab.displayName', 'DSH Tab');
	readonly debounceDelayMs = 250;
	readonly groupId = 'dsh.tab';
	private readonly cache = new Map<string, CacheEntry>();

	constructor(
		private readonly editorAi: IDshEditorAiService,
		private readonly workspace: IWorkspaceContextService,
		private readonly configuration: IConfigurationService,
		private readonly log: ILogService,
		private readonly onError?: (error: unknown) => void,
	) { }

	/** Drop all cached ghosts (document edits invalidate prefix/suffix). */
	clearCache(): void {
		this.cache.clear();
	}

	async provideInlineCompletions(
		model: ITextModel,
		position: Position,
		_context: InlineCompletionContext,
		token: CancellationToken,
	): Promise<InlineCompletions | undefined> {
		if (!this.configuration.getValue<boolean>('dsh.editor.tabCompletion.enabled')) {
			return undefined;
		}
		// IDE-DEF-30: the bridge always exposes `complete`; real readiness
		// (`ctx.llm` nested inject) is reported by complete() itself. Only a
		// missing bridge shape is worth an early exit here.
		if (!this.editorAi.hasBridge()) {
			return undefined;
		}
		if (model.getValueLength() > 200_000) {
			return undefined;
		}
		const allowMultiline = this.configuration.getValue<boolean>('dsh.editor.tabCompletion.allowMultiline') === true;

		const versionId = model.getVersionId();
		const startLine = Math.max(1, position.lineNumber - PREFIX_LINES);
		const endLine = Math.min(model.getLineCount(), position.lineNumber + SUFFIX_LINES);
		const prefix = model.getValueInRange({
			startLineNumber: startLine,
			startColumn: 1,
			endLineNumber: position.lineNumber,
			endColumn: position.column,
		});
		const suffix = model.getValueInRange({
			startLineNumber: position.lineNumber,
			startColumn: position.column,
			endLineNumber: endLine,
			endColumn: model.getLineMaxColumn(endLine),
		});
		const path = relativePathLabel(this.workspace, model.uri);
		const languageId = model.getLanguageId();
		const cacheKey = `${model.uri.toString()}|${versionId}|${position.lineNumber}:${position.column}|ml=${allowMultiline ? 1 : 0}|${prefix.slice(-240)}|${suffix.slice(0, 80)}`;
		const cached = this.cache.get(cacheKey);
		if (cached !== undefined && Date.now() - cached.at < CACHE_TTL_MS) {
			return {
				items: [{
					insertText: cached.text,
					range: Range.fromPositions(position, position),
					isInlineEdit: false,
				}],
			};
		}

		const system = [
			'You are a fill-in-the-middle (FIM) code completion engine inside DSH-IDE.',
			'Given PREFIX and SUFFIX, return ONLY the missing middle that belongs at the cursor.',
			'No markdown fences, no prose, no repeating PREFIX or SUFFIX.',
			allowMultiline
				? 'A short multi-line middle is allowed when the surrounding code clearly needs it; keep it tight. Match indentation and style.'
				: 'Prefer a short completion (often one line; at most a few). Match indentation and style.',
		].join(' ');

		const user = [
			`File: ${path}`,
			`Language: ${languageId}`,
			'<PRE>',
			prefix,
			'<SUF>',
			suffix,
			'<MID>',
		].join('\n');

		const cts = new CancellationTokenSource(token);
		const normalize = (raw: string): string => {
			let insertText = this.editorAi.extractCodeFence(raw, languageId).replace(/\r\n/g, '\n');
			insertText = stripPrefixOverlap(prefix, insertText);
			insertText = stripSuffixOverlap(insertText, suffix);
			return insertText;
		};
		try {
			const result = await this.editorAi.complete({
				kind: 'tab',
				system,
				user,
				maxTokens: MAX_COMPLETION_TOKENS,
				temperature: 0.15,
				stop: ['\n\n\n', '<PRE>', '<SUF>', '<MID>', 'PREFIX>>>', 'SUFFIX>>>'],
				token: cts.token,
				acceptPartialOnAbort: true,
				onDelta: (accumulated) => {
					// ROOT: drop ghost against a mutated buffer; abort stream to free the model.
					if (token.isCancellationRequested || model.getVersionId() !== versionId) {
						cts.cancel();
						return;
					}
					const draft = normalize(accumulated);
					if (allowMultiline) {
						// Settle once a small block is ready (blank-line stop still ends the stream).
						const lines = draft.split('\n').filter(line => line.trim().length > 0);
						if (lines.length >= 4 || draft.length >= 160) {
							cts.cancel();
						}
						return;
					}
					// First complete line (or a long enough single-line mid) → settle for Tab latency.
					const nl = draft.indexOf('\n');
					if (nl >= 0 && draft.slice(0, nl).trim().length > 0) {
						cts.cancel();
						return;
					}
					if (nl < 0 && draft.trim().length >= 48) {
						cts.cancel();
					}
				},
			});
			// ROOT: never apply a completion against a mutated buffer / cancelled request.
			if (token.isCancellationRequested || model.getVersionId() !== versionId) {
				return undefined;
			}
			let insertText = normalize(result.text);
			// Single-line mode: prefer the first line for Tab ghost when the model spilled further.
			if (!allowMultiline) {
				const firstNl = insertText.indexOf('\n');
				if (firstNl >= 0) {
					const head = insertText.slice(0, firstNl);
					if (head.trim().length > 0) {
						insertText = head;
					}
				}
			}
			if (insertText.trim().length === 0) {
				return undefined;
			}
			if (this.cache.size >= CACHE_LIMIT) {
				const first = this.cache.keys().next().value;
				if (first !== undefined) {
					this.cache.delete(first);
				}
			}
			this.cache.set(cacheKey, { text: insertText, at: Date.now() });
			const range = Range.fromPositions(position, position);
			return {
				items: [{
					insertText,
					range,
					isInlineEdit: false,
				}],
			};
		} catch (error) {
			if (!token.isCancellationRequested) {
				this.log.debug(`[dsh.tab] completion failed: ${error instanceof Error ? error.message : String(error)}`);
				// IDE-DEF-30: real unavailability is no longer hidden behind a
				// synchronous isAvailable() gate; surface it once (throttled by
				// the contribution) instead of swallowing every failure.
				this.onError?.(error);
			}
			return undefined;
		} finally {
			cts.dispose();
		}
	}

	disposeInlineCompletions(_completions: InlineCompletions, _reason?: unknown): void {
		// no-op
	}
}

function stripPrefixOverlap(prefix: string, completion: string): string {
	if (completion.length === 0) {
		return completion;
	}
	const max = Math.min(prefix.length, completion.length);
	for (let n = max; n > 0; n--) {
		if (prefix.endsWith(completion.slice(0, n))) {
			return completion.slice(n);
		}
	}
	return completion;
}

function stripSuffixOverlap(completion: string, suffix: string): string {
	if (completion.length === 0 || suffix.length === 0) {
		return completion;
	}
	const max = Math.min(completion.length, suffix.length);
	for (let n = max; n > 0; n--) {
		if (completion.endsWith(suffix.slice(0, n))) {
			return completion.slice(0, completion.length - n);
		}
	}
	return completion;
}

class DshInlineCompletionsContribution extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.dsh.inlineCompletions';

	constructor(
		@ILanguageFeaturesService languageFeaturesService: ILanguageFeaturesService,
		@IDshEditorAiService editorAi: IDshEditorAiService,
		@IWorkspaceContextService workspace: IWorkspaceContextService,
		@IConfigurationService configuration: IConfigurationService,
		@ILogService log: ILogService,
		@ICodeEditorService codeEditorService: ICodeEditorService,
		@INotificationService notificationService: INotificationService,
	) {
		super();
		// Warn at most once per configuration-class failure so every keystroke
		// does not spam toasts; user-cancelled / stream-aborted stays quiet.
		const warned = new Set<string>();
		const onError = (error: unknown): void => {
			const code = editorAiErrorCode(error);
			if (code === undefined || code === 'cancelled' || code === 'aborted' || warned.has(code)) {
				return;
			}
			warned.add(code);
			const message = error instanceof Error ? error.message : String(error);
			notificationService.warn(localize('dsh.tab.unavailable', 'DSH Tab 补全不可用：{0}', message));
		};
		const provider = new DshInlineCompletionsProvider(editorAi, workspace, configuration, log, onError);
		this._register(languageFeaturesService.inlineCompletionsProvider.register({ pattern: '**' }, provider));
		// Per-editor content listeners must die with the editor (wave 4 perf):
		// registering them on the contribution store leaked one listener per
		// closed editor for the whole window lifetime.
		const attach = (editor: ICodeEditor): void => {
			const change = editor.onDidChangeModelContent(() => provider.clearCache());
			const dispose = editor.onDidDispose(() => {
				change.dispose();
				dispose.dispose();
			});
		};
		this._register(codeEditorService.onCodeEditorAdd(editor => attach(editor)));
		for (const editor of codeEditorService.listCodeEditors()) {
			attach(editor);
		}
	}
}

registerWorkbenchContribution2(DshInlineCompletionsContribution.ID, DshInlineCompletionsContribution, WorkbenchPhase.AfterRestored);
