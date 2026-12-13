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
import { IInstantiationService, ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { KeybindingWeight } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';
import { IMarkerService, MarkerSeverity } from '../../../../../platform/markers/common/markers.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IQuickInputService } from '../../../../../platform/quickinput/common/quickInput.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { ResourceContextKey } from '../../../../common/contextkeys.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IDshEditorAiService } from '../../../../services/dshEditorAi/common/dshEditorAi.js';
import { TerminalContextMenuGroup } from '../../../terminal/browser/terminalMenus.js';
import { ITerminalService } from '../../../terminal/browser/terminal.js';
import { SearchContext } from '../../../search/common/constants.js';
import { getSearchView } from '../../../search/browser/searchActionsBase.js';
import {
	isSearchTreeFileMatch,
	isSearchTreeMatch,
} from '../../../search/browser/searchTreeModel/searchTreeCommon.js';
import {
	absolutePathLabel,
	activeCodeEditor,
	activeResource,
	readDiagnostics,
	readSelection,
} from '../capabilities/dshIdeContext.js';
import { VIEW_ID as SEARCH_VIEW_ID } from '../../../../services/search/common/search.js';
import { DshInlineEditWidget } from '../ai/dshInlineEditWidget.js';
import {
	attachFileReferenceIntoDsh,
	attachSelectionIntoDsh,
	resolveAttachServices,
} from './dshCompose.js';

const FILE_SCHEME = ContextKeyExpr.or(
	ResourceContextKey.Scheme.isEqualTo(Schemas.file),
	ResourceContextKey.Scheme.isEqualTo(Schemas.vscodeRemote),
	ResourceContextKey.Scheme.isEqualTo(Schemas.untitled),
);

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.inlineEdit',
			title: localize2('dsh.inlineEdit', 'Inline Edit with DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib + 5,
				when: EditorContextKeys.editorTextFocus,
				primary: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyK,
			},
			menu: [{
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 0,
				when: FILE_SCHEME,
			}],
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const editor = accessor.get(ICodeEditorService).getActiveCodeEditor();
		if (!editor || editor.isSimpleWidget) {
			accessor.get(INotificationService).info(localize('dsh.inlineEdit.noEditor', '没有活动编辑器。'));
			return;
		}
		accessor.get(IInstantiationService).createInstance(DshInlineEditWidget, editor, undefined);
	}
});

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

		if (!editorAi.isAvailable()) {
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
			const report = readDiagnostics(workspace, accessor.get(IMarkerService), resource, 12);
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

			// ROOT: same PeekView + EmbeddedDiffEditor Accept path as Inline Edit.
			accessor.get(IInstantiationService).createInstance(DshInlineEditWidget, editor, {
				range,
				title: localize('dsh.fix.title', 'Fix with DSH'),
				initialInstruction: [
					`Fix diagnostic: [${intersecting.severity}] ${intersecting.message}`,
					'Return only the corrected replacement for the highlighted range.',
				].join('\n'),
				autoGenerate: true,
			});
		} catch (error) {
			notification.error(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.terminalGenerate',
			title: localize2('dsh.terminalGenerate', 'Generate Terminal Command with DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.TerminalInstanceContext,
				group: TerminalContextMenuGroup.Chat,
				order: 0,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const quickInput = accessor.get(IQuickInputService);
		const terminalService = accessor.get(ITerminalService);
		const notification = accessor.get(INotificationService);
		const editorAi = accessor.get(IDshEditorAiService);
		const instance = terminalService.activeInstance;
		if (instance === undefined) {
			notification.info(localize('dsh.terminalGenerate.noTerm', '当前没有活动终端。'));
			return;
		}
		if (!editorAi.isAvailable()) {
			notification.warn(localize('dsh.terminalGenerate.noBridge', 'DSH 编辑器 AI 桥未就绪：请确认 Host 插件已激活且已配置模型。'));
			return;
		}

		const instruction = await quickInput.input({
			title: localize('dsh.terminalGenerate.title', 'Generate shell command'),
			placeHolder: localize('dsh.terminalGenerate.placeholder', 'Describe the command you want…'),
		});
		if (instruction === undefined || instruction.trim().length === 0) {
			return;
		}

		const cwd = instance.cwd ? `cwd=${instance.cwd}` : 'cwd=(unknown)';
		try {
			const result = await editorAi.complete({
				kind: 'inlineEdit',
				system: 'You generate a single shell command. Reply with ONLY the command line — no markdown, no explanation, no prompt symbols.',
				user: [
					`Terminal: ${instance.title} (${cwd})`,
					`Request: ${instruction.trim()}`,
				].join('\n'),
				maxTokens: 256,
				temperature: 0.2,
			});
			let command = editorAi.extractCodeFence(result.text, 'bash').trim();
			command = command.replace(/^\$\s+/, '').replace(/^#\s+/, '');
			if (command.length === 0) {
				notification.info(localize('dsh.terminalGenerate.empty', '模型没有返回命令。'));
				return;
			}
			await instance.focusWhenReady(true);
			await instance.sendText(command, false);
			notification.info(localize('dsh.terminalGenerate.inserted', '已插入终端输入行（未执行）。'));
		} catch (error) {
			notification.error(error instanceof Error ? error.message : String(error));
		}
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
		const attachServices = resolveAttachServices(accessor);
		const notification = accessor.get(INotificationService);
		const workspace = accessor.get(IWorkspaceContextService);
		const viewsService = accessor.get(IViewsService);
		const searchView = getSearchView(viewsService)
			?? viewsService.getViewWithId(SEARCH_VIEW_ID) as ReturnType<typeof getSearchView>;
		const focus = searchView?.getControl().getFocus()[0];
		const selected = searchView?.getControl().getSelection().find(x => x !== null);

		const element = focus ?? selected;
		if (element && isSearchTreeMatch(element)) {
			const fileMatch = element.parent();
			const path = absolutePathLabel(workspace, fileMatch.resource);
			const range = element.range();
			const text = element.fullMatchText(true);
			await attachSelectionIntoDsh(attachServices, {
				path,
				startLine: range.startLineNumber,
				endLine: range.endLineNumber,
				text: text.length > 0 ? text : element.text(),
			});
			return;
		}
		if (element && isSearchTreeFileMatch(element)) {
			const path = absolutePathLabel(workspace, element.resource);
			await attachFileReferenceIntoDsh(attachServices, { path, kind: 'file' });
			return;
		}

		// Fallback: active editor selection/file
		try {
			const facts = readSelection(workspace, accessor.get(ICodeEditorService));
			if (!facts.empty) {
				await attachSelectionIntoDsh(attachServices, facts);
				return;
			}
		} catch {
			// fall through
		}
		try {
			const resource = activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
			const path = absolutePathLabel(workspace, resource);
			await attachFileReferenceIntoDsh(attachServices, { path, kind: 'file' });
		} catch (error) {
			notification.info(error instanceof Error ? error.message : String(error));
		}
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
