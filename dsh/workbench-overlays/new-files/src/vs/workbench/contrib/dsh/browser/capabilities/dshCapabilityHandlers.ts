/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationTokenSource } from '../../../../../base/common/cancellation.js';
import { Event } from '../../../../../base/common/event.js';
import { URI } from '../../../../../base/common/uri.js';
import { basename, isEqual } from '../../../../../base/common/resources.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IModelService } from '../../../../../editor/common/services/model.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { formatDocumentWithSelectedProvider, FormattingMode } from '../../../../../editor/contrib/format/browser/format.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { Progress } from '../../../../../platform/progress/common/progress.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ISearchViewModelWorkbenchService } from '../../../search/browser/searchTreeModel/searchViewModelWorkbenchService.js';
import { ITestResultService } from '../../../testing/common/testResultService.js';
import { isFailedState } from '../../../testing/common/testingStates.js';
import { TestResultState } from '../../../testing/common/testTypes.js';
import { ITerminalService } from '../../../terminal/browser/terminal.js';
import { EditorResourceAccessor, SaveReason, SideBySideEditor } from '../../../../common/editor.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { ITextFileService } from '../../../../services/textfile/common/textfiles.js';
import { API_OPEN_DIFF_EDITOR_COMMAND_ID } from '../../../../browser/parts/editor/editorCommands.js';
import {
	absolutePathLabel,
	activeResource,
	readDiagnostics,
	relativePathLabel,
	resolveWorkspacePath,
} from './dshIdeContext.js';
import { rememberDiffProposal } from './dshDiffProposals.js';
import { DshIgnoreMatcher } from './dshIgnore.js';
import { executeDshBusCommand } from '../commands/dshIdeBus.js';

const DIAG_WAIT_QUIET_MS = 180;
const DIAG_WAIT_STABLE_READS = 2;
const DIAG_WAIT_MAX_MS = 2_500;

const DIFF_SCHEME = 'dsh-ide-diff';
const BUFFER_PREVIEW_CHARS = 400;

export class DshCapabilityHandlers {

	private readonly diffContents = new Map<string, string>();
	private diffProviderRegistered = false;
	private diffSeq = 0;
	private readonly ignore: DshIgnoreMatcher;

	constructor(
		private readonly workspace: IWorkspaceContextService,
		private readonly codeEditorService: ICodeEditorService,
		private readonly editorService: IEditorService,
		private readonly markerService: IMarkerService,
		private readonly textFileService: ITextFileService,
		private readonly textModelService: ITextModelService,
		private readonly modelService: IModelService,
		private readonly languageService: ILanguageService,
		private readonly commandService: ICommandService,
		private readonly instantiationService: IInstantiationService,
		private readonly fileService: IFileService,
		private readonly searchViewModelService: ISearchViewModelWorkbenchService,
		private readonly testResultService: ITestResultService,
		private readonly scmService: ISCMService,
		private readonly terminalService: ITerminalService,
	) {
		this.ignore = new DshIgnoreMatcher(workspace, fileService);
	}

	async execute(capability: string, args: unknown): Promise<unknown> {
		await this.ignore.ensureLoaded();
		switch (capability) {
			case 'ide.context':
				return this.contextSnapshot(asRecord(args));
			case 'ide.diagnostics':
				return this.diagnostics(asRecord(args));
			case 'ide.openFile':
				return this.openFile(asRecord(args));
			case 'ide.showDiff':
				return this.showDiff(asRecord(args));
			case 'ide.buffers':
				return this.buffers(asRecord(args));
			case 'ide.format':
				return this.formatDocument(asRecord(args));
			// §2 model tools (M4): read-only supplements. No execution surface.
			case 'ide.testFailures':
				return this.testFailures(asRecord(args));
			case 'ide.searchView':
				return this.searchView(asRecord(args));
			case 'ide.statPath':
				return this.statPath(asRecord(args));
			case 'ide.scmStatus':
				return this.scmStatus(asRecord(args));
			case 'ide.terminalTail':
				return this.terminalTail(asRecord(args));
			// W3 bridge bus: { rpcId, method, payload } → { ok, value|error } (dshIdeBus.ts).
			case 'ide.bus': {
				const job = asRecord(args);
				return executeDshBusCommand(this.commandService, job.method as string, job.payload);
			}
			default:
				throw new Error(`Unknown IDE capability: ${capability}`);
		}
	}

	/** AO-17 P1 batch 16: window counterpart of the windowless `ide.statPath` — same shape, workspace folder + .dshignore rules. */
	private async statPath(args: Record<string, unknown>) {
		const path = requiredString(args.path, 'path');
		const resource = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(resource);
		const label = relativePathLabel(this.workspace, resource);
		try {
			const stat = await this.fileService.stat(resource);
			return { kind: stat.isDirectory ? 'folder' : 'file', path: label, source: 'window' };
		} catch {
			return { kind: 'missing', path: label, source: 'window' };
		}
	}

	private assertNotIgnored(resource: URI): void {
		if (this.ignore.isIgnored(resource)) {
			throw new Error(`${relativePathLabel(this.workspace, resource)} is blocked by .dshignore`);
		}
	}

	/**
	 * Short facts for Host systemPrompt.context (not a model tool).
	 * Absolute paths align Chip mentions / openIdeFile with Desktop absoluteMention.
	 */
	private contextSnapshot(args: Record<string, unknown> = {}) {
		const folders = this.workspace.getWorkspace().folders.map(folder => ({
			name: folder.name,
			path: folder.uri.fsPath || folder.uri.toString(),
		}));

		let activeFile: string | undefined;
		let cursor: { line: number; column: number } | undefined;
		let selection: { startLine: number; startColumn: number; endLine: number; endColumn: number } | undefined;
		try {
			const resource = activeResource(this.editorService, this.codeEditorService);
			activeFile = absolutePathLabel(this.workspace, resource);
			const editor = this.codeEditorService.getActiveCodeEditor()
				?? this.codeEditorService.getFocusedCodeEditor();
			const position = editor?.getPosition();
			if (position) {
				cursor = { line: position.lineNumber, column: position.column };
			}
			const range = editor?.getSelection();
			if (range && !range.isEmpty()) {
				selection = {
					startLine: range.startLineNumber,
					startColumn: range.startColumn,
					endLine: range.endLineNumber,
					endColumn: range.endColumn,
				};
			}
		} catch {
			/* no active editor */
		}

		const openEditors: string[] = [];
		for (const editor of this.editorService.visibleEditors) {
			const resource = EditorResourceAccessor.getOriginalUri(editor, { supportSideBySide: SideBySideEditor.PRIMARY })
				?? editor.resource;
			if (resource === undefined) {
				continue;
			}
			if (this.ignore.isIgnored(resource)) {
				continue;
			}
			const label = absolutePathLabel(this.workspace, resource);
			if (!openEditors.includes(label)) {
				openEditors.push(label);
			}
			if (openEditors.length >= 12) {
				break;
			}
		}

		if (activeFile !== undefined) {
			try {
				const active = activeResource(this.editorService, this.codeEditorService);
				if (this.ignore.isIgnored(active)) {
					activeFile = undefined;
					cursor = undefined;
					selection = undefined;
				}
			} catch {
				/* keep */
			}
		}

		const lastEditedPath = optionalString(args.lastEditedPath);
		return {
			folders,
			activeFile,
			cursor,
			selection,
			openEditors,
			...(lastEditedPath !== undefined ? { lastEditedPath } : {}),
		};
	}

	/** dsh.ide.getEditorContext (Q56): structured status + the live short facts. */
	getEditorContextValue() {
		const snap = this.contextSnapshot({});
		if (snap.activeFile === undefined) {
			return { status: 'no-document', folders: snap.folders, openEditors: snap.openEditors };
		}
		return { status: 'ok', ...snap };
	}

	/** dsh.ide.getDiagnostics (Q56): the ide.diagnostics report plus an explicit status. */
	async getDiagnosticsValue(args: unknown) {
		const record = asRecord(args ?? {});
		const raw = record.resource !== undefined && record.path === undefined ? { ...record, path: record.resource } : record;
		try {
			const report = await this.diagnostics(raw);
			if (report.count > 0) return { status: 'ok', ...report };
			return { status: 'empty', ...report };
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (/no active (file|editor)/i.test(message)) {
				return { status: 'no-document', path: undefined, count: 0, truncated: false, items: [] };
			}
			throw error;
		}
	}

	private async diagnostics(args: Record<string, unknown>) {
		const scope = args.scope === 'workspace' ? 'workspace' : 'file';
		if (scope === 'workspace') {
			const report = readDiagnostics(this.workspace, this.markerService, undefined);
			const items = report.items.filter(item => {
				try {
					return !this.ignore.isIgnored(resolveWorkspacePath(this.workspace, item.path));
				} catch {
					return true;
				}
			});
			return { ...report, items, count: items.length, truncated: items.length < report.count };
		}
		const path = optionalString(args.path);
		const resource = path !== undefined
			? resolveWorkspacePath(this.workspace, path)
			: activeResource(this.editorService, this.codeEditorService);
		this.assertNotIgnored(resource);
		if (args.waitStable === true) {
			await this.waitMarkersStable(resource);
		}
		return readDiagnostics(this.workspace, this.markerService, resource);
	}

	/**
	 * Event-driven marker quiet period for one URI (ROOT settle — not Host polling).
	 */
	private async waitMarkersStable(resource: URI): Promise<void> {
		const deadline = Date.now() + DIAG_WAIT_MAX_MS;
		const signature = (): string => {
			const markers = this.markerService.read({ resource });
			return `${markers.length}|${markers.slice(0, 40).map(m =>
				`${m.startLineNumber}:${m.severity}:${m.message}`).join('|')}`;
		};
		let last = signature();
		let streak = 0;
		while (Date.now() < deadline) {
			const changed = Event.toPromise(Event.filter(
				this.markerService.onMarkerChanged,
				uris => uris.some(uri => isEqual(uri, resource)),
			));
			const timedOut = new Promise<'timeout'>(resolve => {
				setTimeout(() => resolve('timeout'), DIAG_WAIT_QUIET_MS);
			});
			const winner = await Promise.race([changed.then(() => 'change' as const), timedOut]);
			if (winner === 'change') {
				streak = 0;
				last = signature();
				continue;
			}
			const next = signature();
			if (next === last) {
				streak += 1;
				if (streak >= DIAG_WAIT_STABLE_READS) {
					return;
				}
			} else {
				streak = 0;
				last = next;
			}
		}
	}

	private async openFile(args: Record<string, unknown>) {
		const path = requiredString(args.path, 'path');
		const resource = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(resource);
		const line = optionalPositiveInt(args.line);
		const endLine = optionalPositiveInt(args.endLine);
		const column = optionalPositiveInt(args.column);
		const startLine = line;
		const stopLine = endLine !== undefined && line !== undefined && endLine >= line ? endLine : line;
		await this.editorService.openEditor({
			resource,
			options: {
				pinned: true,
				revealIfOpened: true,
				selection: startLine !== undefined
					? {
						startLineNumber: startLine,
						startColumn: column ?? 1,
						endLineNumber: stopLine ?? startLine,
						// Full-line reveal when a range is requested; caret when single line.
						endColumn: stopLine !== undefined && stopLine !== startLine
							? Number.MAX_SAFE_INTEGER
							: (column ?? 1),
					}
					: undefined,
			},
		});
		return {
			path: relativePathLabel(this.workspace, resource),
			line: line ?? null,
			endLine: stopLine !== undefined && stopLine !== line ? stopLine : null,
			column: column ?? null,
			opened: true,
		};
	}

	/**
	 * Internal post-write hook — not a model-facing tool.
	 * ROOT path: resolve model + FormattingMode.Silent (no openEditor / no focus steal).
	 */
	private async formatDocument(args: Record<string, unknown>) {
		const path = requiredString(args.path, 'path');
		const resource = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(resource);
		const label = relativePathLabel(this.workspace, resource);
		const cts = new CancellationTokenSource();
		let ref;
		try {
			ref = await this.textModelService.createModelReference(resource);
		} catch {
			return { path: label, formatted: false, reason: 'model unavailable' };
		}
		try {
			const model = ref.object.textEditorModel;
			await this.instantiationService.invokeFunction(
				formatDocumentWithSelectedProvider,
				model,
				FormattingMode.Silent,
				Progress.None,
				cts.token,
			);
			if (this.textFileService.isDirty(resource)) {
				await this.textFileService.save(resource, { reason: SaveReason.EXPLICIT });
			}
			return { path: label, formatted: true };
		} catch {
			return { path: label, formatted: false, reason: 'no formatter' };
		} finally {
			cts.dispose();
			ref.dispose();
		}
	}

	private ensureDiffProvider(): void {
		if (this.diffProviderRegistered) {
			return;
		}
		this.diffProviderRegistered = true;
		this.textModelService.registerTextModelContentProvider(DIFF_SCHEME, {
			provideTextContent: async (resource) => {
				const existing = this.modelService.getModel(resource);
				if (existing) {
					return existing;
				}
				const text = this.diffContents.get(resource.path) ?? '';
				const language = this.languageService.createByFilepathOrFirstLine(resource);
				return this.modelService.createModel(text, language, resource, false);
			},
		});
	}

	private async showDiff(args: Record<string, unknown>) {
		const path = requiredString(args.path, 'path');
		const modified = requiredString(args.modified, 'modified');
		const original = optionalString(args.original);
		const title = optionalString(args.title) ?? `${basename(resolveWorkspacePath(this.workspace, path))} (proposed)`;
		const fileUri = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(fileUri);

		this.ensureDiffProvider();
		const id = `${++this.diffSeq}`;
		const modifiedUri = URI.from({ scheme: DIFF_SCHEME, path: `/modified/${id}/${basename(fileUri)}` });
		this.diffContents.set(modifiedUri.path, modified);

		let originalUri: URI;
		if (original !== undefined) {
			originalUri = URI.from({ scheme: DIFF_SCHEME, path: `/original/${id}/${basename(fileUri)}` });
			this.diffContents.set(originalUri.path, original);
		} else {
			originalUri = fileUri;
			try {
				await this.textFileService.read(fileUri, { acceptTextOnly: true });
			} catch {
				originalUri = URI.from({ scheme: DIFF_SCHEME, path: `/original/${id}/${basename(fileUri)}` });
				this.diffContents.set(originalUri.path, '');
			}
		}

		await this.commandService.executeCommand(API_OPEN_DIFF_EDITOR_COMMAND_ID, originalUri, modifiedUri, title);
		const pathLabel = relativePathLabel(this.workspace, fileUri);
		rememberDiffProposal({
			id,
			pathLabel,
			fileUri,
			modifiedUri,
			originalUri,
			modified,
			title,
			createdAt: Date.now(),
		});
		return {
			path: pathLabel,
			title,
			opened: true,
			proposalId: id,
			pending: true,
			hint: 'Human must Accept/Reject in the IDE (dsh.acceptProposedDiff / dsh.rejectProposedDiff). Do not assume the file was written.',
		};
	}

	private buffers(args: Record<string, unknown>) {
		const path = optionalString(args.path);
		if (path !== undefined) {
			const resource = resolveWorkspacePath(this.workspace, path);
			this.assertNotIgnored(resource);
			if (!this.textFileService.isDirty(resource)) {
				throw new Error(`${relativePathLabel(this.workspace, resource)} is not a dirty buffer.`);
			}
			const model = this.modelService.getModel(resource);
			if (model === null) {
				throw new Error(`No text model for ${path}.`);
			}
			return {
				path: relativePathLabel(this.workspace, resource),
				dirty: true,
				languageId: model.getLanguageId(),
				text: model.getValue(),
			};
		}

		const items: {
			readonly path: string;
			readonly languageId: string;
			readonly length: number;
			readonly preview: string;
		}[] = [];
		for (const model of this.modelService.getModels()) {
			if (!this.textFileService.isDirty(model.uri) || this.ignore.isIgnored(model.uri)) {
				continue;
			}
			const text = model.getValue();
			items.push({
				path: relativePathLabel(this.workspace, model.uri),
				languageId: model.getLanguageId(),
				length: text.length,
				preview: text.length <= BUFFER_PREVIEW_CHARS
					? text
					: `${text.slice(0, BUFFER_PREVIEW_CHARS)}\n…`,
			});
			if (items.length >= 40) {
				break;
			}
		}
		return { count: items.length, buffers: items };
	}

	/**
	 * §2 `ide_test_failures`: the last completed test run's failures only.
	 * Read-only projection — never starts a run (that would be an execution surface).
	 */
	private testFailures(args: Record<string, unknown>) {
		const limit = optionalPositiveInt(args.limit) ?? 50;
		const results = [...this.testResultService.results];
		const latest = results.at(-1);
		if (latest === undefined) {
			return { count: 0, total: 0, failures: [], completedAt: null };
		}
		const failures: {
			readonly id: string;
			readonly label: string;
			readonly uri: string | undefined;
			readonly messages: readonly string[];
		}[] = [];
		for (const item of latest.tests) {
			if (!isFailedState(item.ownComputedState)) {
				continue;
			}
			failures.push({
				id: item.item.extId,
				label: item.item.label,
				uri: item.item.uri ? relativePathLabel(this.workspace, item.item.uri) : undefined,
				messages: item.tasks.flatMap(task => task.messages.map(message =>
					typeof message.message === 'string' ? message.message : message.message.value)),
			});
			if (failures.length >= limit) {
				break;
			}
		}
		return {
			count: failures.length,
			// Errored (crash/timeout) counts as a failure too, per isFailedState.
			total: latest.counts[TestResultState.Failed] + latest.counts[TestResultState.Errored],
			failures,
			completedAt: latest.completedAt ?? null,
		};
	}

	/**
	 * §2 `ide_search_view`: the current Search model slice.
	 *
	 * Reads `ISearchViewModelWorkbenchService.searchModel` — the same model the
	 * Search view renders — instead of scraping the view's DOM. DOM scraping was
	 * the original implementation and silently returned empty forever because the
	 * selector it looked for never existed in this tree (probe-ide-tools-
	 * registration now pins the model-based path). Never starts a search.
	 */
	private searchView(args: Record<string, unknown>) {
		const limit = optionalPositiveInt(args.limit) ?? 30;
		const model = this.searchViewModelService.searchModel;
		const result = model?.searchResult;
		if (result === undefined) {
			return { open: false, query: null, count: 0, matches: [] };
		}
		const query = result.query;
		if (query === null) {
			// The service is a singleton that always exists, so `open` reports
			// whether a search query is loaded, not whether the service resolved.
			return { open: false, query: null, count: 0, matches: [] };
		}
		if (!result.hasChildren) {
			return { open: true, query: query.contentPattern.pattern, count: 0, fileCount: 0, matches: [] };
		}
		const matches: {
			readonly label: string;
			readonly path: string;
			readonly line: number;
			readonly preview: string;
		}[] = [];
		for (const fileMatch of result.matches()) {
			const path = relativePathLabel(this.workspace, fileMatch.resource);
			for (const match of fileMatch.matches()) {
				const preview = match.preview();
				matches.push({
					label: `${path}:${match.range().startLineNumber}`,
					path,
					line: match.range().startLineNumber,
					preview: preview.inside.length > 0 ? preview.inside : match.text(),
				});
				if (matches.length >= limit) {
					break;
				}
			}
			if (matches.length >= limit) {
				break;
			}
		}
		return {
			open: true,
			query: query.contentPattern.pattern,
			count: result.count(),
			fileCount: result.fileCount(),
			matches,
		};
	}

	/**
	 * §2 `ide_scm_status`: short SCM state — repository count and per-group counts.
	 * Never commits, stages, or mutates; pure read of the registered providers.
	 */
	private scmStatus(args: Record<string, unknown>) {
		const maxRepositories = optionalPositiveInt(args.maxRepositories) ?? 8;
		const repositories: {
			readonly label: string;
			readonly root: string | undefined;
			readonly groups: readonly { readonly label: string; readonly count: number }[];
		}[] = [];
		for (const repository of this.scmService.repositories) {
			const provider = repository.provider;
			repositories.push({
				label: provider.label || provider.name,
				root: provider.rootUri ? relativePathLabel(this.workspace, provider.rootUri) : undefined,
				groups: [...provider.groups].map(group => ({
					label: group.label,
					count: group.resources.length,
				})),
			});
			if (repositories.length >= maxRepositories) {
				break;
			}
		}
		return { repositoryCount: this.scmService.repositoryCount, repositories };
	}

	/**
	 * §2 `ide_terminal_tail`: read-only tail of the active human terminal buffer.
	 * Explicitly cannot send input — no `sendText`, no `sendKey`, no shell exec.
	 */
	private terminalTail(args: Record<string, unknown>) {
		const lines = optionalPositiveInt(args.lines) ?? 80;
		const instance = this.terminalService.activeInstance
			?? this.terminalService.instances[0];
		const xterm = instance?.xterm;
		if (instance === undefined || xterm === undefined) {
			return { open: instance !== undefined, name: instance?.title ?? null, lines: [] };
		}
		const tail: string[] = [];
		for (const line of xterm.getBufferReverseIterator()) {
			tail.push(line);
			if (tail.length >= lines) {
				break;
			}
		}
		tail.reverse();
		return {
			open: true,
			name: instance.title,
			lines: tail,
		};
	}
}

function asRecord(args: unknown): Record<string, unknown> {
	if (args !== null && typeof args === 'object' && !Array.isArray(args)) {
		return args as Record<string, unknown>;
	}
	return {};
}

function optionalString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function requiredString(value: unknown, name: string): string {
	if (typeof value !== 'string' || value.trim().length === 0) {
		throw new Error(`${name} is required`);
	}
	return value;
}

function optionalPositiveInt(value: unknown): number | undefined {
	if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
		return undefined;
	}
	return value;
}
