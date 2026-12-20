/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { KeyCode, KeyMod } from '../../../../../base/common/keyCodes.js';
import { Schemas } from '../../../../../base/common/network.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { EditorContextKeys } from '../../../../../editor/common/editorContextKeys.js';
import { Range } from '../../../../../editor/common/core/range.js';
import { localize, localize2 } from '../../../../../nls.js';
import { Action2, MenuId, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { KeybindingWeight } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';
import { IMarkerService, MarkerSeverity } from '../../../../../platform/markers/common/markers.js';
import { INotificationService, Severity } from '../../../../../platform/notification/common/notification.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { ResourceContextKey } from '../../../../common/contextkeys.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IDshEditorAiService } from '../../../../services/dshEditorAi/common/dshEditorAi.js';
import { SearchContext } from '../../../search/common/constants.js';
import {
	absolutePathLabel,
	activeCodeEditor,
	activeResource,
	readDiagnostics,
} from '../capabilities/dshIdeContext.js';
import { DSH_ADD_TO_SESSION_COMMAND_ID, addSearchToSession, addToSession } from './dshAddToSession.js';

const FILE_SCHEME = ContextKeyExpr.or(
	ResourceContextKey.Scheme.isEqualTo(Schemas.file),
	ResourceContextKey.Scheme.isEqualTo(Schemas.vscodeRemote),
	ResourceContextKey.Scheme.isEqualTo(Schemas.untitled),
);

/**
 * Wave 4 (WB-Q6 / WB-Q24): the independent Inline Edit PeekView widget and the
 * terminal "generate command" prompt are retired. `dsh.inlineEdit` and
 * `dsh.terminalGenerate` are NOT registered (no aliases). `dsh.fixWithSession`
 * keeps its id and single-shot fix semantics, but the result is offered in a
 * notification with an explicit Apply action instead of a floating diff widget.
 */
registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.fixWithSession',
			title: localize2('dsh.fixWithSession', 'Fix with DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 0.5,
				when: FILE_SCHEME,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const notification = accessor.get(INotificationService);
		const editorAi = accessor.get(IDshEditorAiService);
		const codeEditorService = accessor.get(ICodeEditorService);
		const workspace = accessor.get(IWorkspaceContextService);
		const markerService = accessor.get(IMarkerService);

		if (!editorAi.hasBridge()) {
			notification.warn(localize('dsh.fix.noBridge', 'DSH 编辑器 AI 桥未就绪：请确认 Host 插件已激活且已配置模型。'));
			return;
		}

		try {
			const editor = activeCodeEditor(codeEditorService);
			const model = editor.getModel();
			if (!model) {
				return;
			}
			const resource = model.uri;
			const report = readDiagnostics(workspace, markerService, resource, 12);
			if (report.items.length === 0) {
				notification.info(localize('dsh.fix.none', '当前文件没有错误或警告可修。'));
				return;
			}

			const selection = editor.getSelection();
			const intersecting = report.items.find(item => {
				if (!selection) {
					return true;
				}
				return Range.areIntersectingOrTouching(selection, {
					startLineNumber: item.startLine,
					startColumn: item.startColumn,
					endLineNumber: item.endLine,
					endColumn: item.endColumn,
				});
			}) ?? report.items[0];

			// Prefer the marker span; expand to whole line(s) only for empty carets.
			let range = new Range(
				intersecting.startLine,
				Math.max(1, intersecting.startColumn),
				intersecting.endLine,
				Math.max(1, intersecting.endColumn),
			);
			if (range.isEmpty()) {
				range = new Range(
					intersecting.startLine,
					1,
					intersecting.endLine,
					model.getLineMaxColumn(intersecting.endLine),
				);
			}
			const original = model.getValueInRange(range);
			const versionId = model.getVersionId();
			const languageId = model.getLanguageId();

			// Single-shot ctx.llm generation (no standalone Inline Edit surface).
			let result;
			try {
				result = await editorAi.complete({
					kind: 'inlineEdit',
					system: 'You fix one diagnostic. Reply with ONLY the corrected replacement for the highlighted range — no markdown, no explanation, no code fences.',
					user: [
						`File: ${absolutePathLabel(workspace, resource)}`,
						`Language: ${languageId}`,
						`Diagnostic: [${intersecting.severity}] ${intersecting.message}`,
						'<ORIGINAL>',
						original,
						'<REPLACEMENT>',
					].join('\n'),
					maxTokens: 800,
					temperature: 0.2,
				});
			} catch (error) {
				notification.error(localize('dsh.fix.failed', 'Fix with DSH 失败：{0}', error instanceof Error ? error.message : String(error)));
				return;
			}
			const replacement = editorAi.extractCodeFence(result.text, languageId).replace(/\r\n/g, '\n');
			if (replacement.trim().length === 0) {
				notification.info(localize('dsh.fix.empty', '模型没有返回可应用的修复。'));
				return;
			}
			if (replacement === original) {
				notification.info(localize('dsh.fix.same', '模型认为当前代码无需修改。'));
				return;
			}

			const preview = replacement.length > 200 ? `${replacement.slice(0, 199)}…` : replacement;
			notification.prompt(
				Severity.Info,
				localize('dsh.fix.proposed', 'DSH 修复建议（未应用）：{0}', preview.replace(/\s+/g, ' ')),
				[
					{
						label: localize('dsh.fix.apply', '应用修复'),
						run: () => {
							if (model.isDisposed() || model.getVersionId() !== versionId) {
								notification.warn(localize('dsh.fix.stale', '原文已变化，已取消应用。请重新运行 Fix with DSH。'));
								return;
							}
							editor.pushUndoStop();
							editor.executeEdits('dsh.fixWithSession', [{ range, text: replacement, forceMoveMarkers: true }]);
							editor.pushUndoStop();
						},
					},
					{
						label: localize('dsh.fix.dismiss', '关闭'),
						run: () => { /* no-op */ },
					},
				],
			);
		} catch (error) {
			notification.error(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: DSH_ADD_TO_SESSION_COMMAND_ID,
			title: localize2('dsh.addToSession', 'Add to DSH Session'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib + 5,
				when: ContextKeyExpr.or(EditorContextKeys.editorTextFocus, ContextKeyExpr.has('terminalFocus')),
				primary: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyK,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await addToSession(accessor);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.suggestAtCursor',
			title: localize2('dsh.suggestAtCursor', 'Trigger DSH Tab Completion'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib + 5,
				when: EditorContextKeys.editorTextFocus,
				primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.Space,
			},
			menu: {
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 4,
				when: FILE_SCHEME,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const editor = accessor.get(ICodeEditorService).getActiveCodeEditor();
		if (!editor) {
			return;
		}
		await editor.trigger('dsh', 'editor.action.inlineSuggest.trigger', null);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendSelectionFromSearch',
			title: localize2('dsh.sendSelectionFromSearch', 'Add to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: false,
			menu: {
				id: MenuId.SearchContext,
				group: 'z_dsh',
				order: 1,
				when: ContextKeyExpr.and(SearchContext.FileMatchOrMatchFocusKey, SearchContext.SearchResultHeaderFocused.negate()),
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await addSearchToSession(accessor);
	}
});

/** Whether the active editor has error/warning markers (for lightbulb when). */
export function activeEditorHasFixableMarkers(accessor: ServicesAccessor): boolean {
	try {
		const resource = activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
		const markers = accessor.get(IMarkerService).read({ resource });
		return markers.some(m => m.severity === MarkerSeverity.Error || m.severity === MarkerSeverity.Warning);
	} catch {
		return false;
	}
}
