/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { IMarkerService, MarkerSeverity } from '../../../../../platform/markers/common/markers.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';

/**
 * What the IDE adds to DSH, and nothing more.
 *
 * VS Code's value here is context the Host cannot see: the current selection,
 * the current file, the current diagnostics. Each command hands that context
 * to the DSH composer through the single client-half bridge
 * (`window.__DSH_IDE__`), which the DSH plugin installs on this same document.
 */

interface IDshClientBridge {
	compose(text: string): boolean;
	focus(): boolean;
	setWorkspace(path: string): boolean;
}

function bridge(): IDshClientBridge {
	const api = (globalThis as { __DSH_IDE__?: IDshClientBridge }).__DSH_IDE__;
	if (api === undefined || typeof api.compose !== 'function') {
		throw new Error('DSH 面板还没有加载完成，等一下再试。');
	}
	return api;
}

function relativePath(accessor: ServicesAccessor, resource: URI): string {
	const workspace = accessor.get(IWorkspaceContextService);
	return workspace.getWorkspaceFolder(resource)?.name ?? resource.path;
}

function sendToDsh(text: string): void {
	const api = bridge();
	if (!api.compose(text)) {
		throw new Error('DSH 的输入框没有找到，先把 DSH 面板打开。');
	}
	api.focus();
}

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendSelection',
			title: { value: 'Send Selection to DSH', original: '把选中内容发给 DSH' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		const editor = accessor.get(ICodeEditorService).getActiveCodeEditor();
		if (editor === null) {
			throw new Error('当前没有可用的编辑器。');
		}
		const model = editor.getModel();
		if (model === null) {
			throw new Error('当前没有可用的编辑器。');
		}
		const selection = editor.getSelection();
		if (selection === null) {
			throw new Error('当前没有选中任何内容。');
		}
		const text = model.getValueInRange(selection);
		if (text.trim() === '') {
			throw new Error('当前没有选中任何内容。');
		}
		const start = selection.startLineNumber;
		const end = selection.endLineNumber;
		const range = start === end ? `第 ${start} 行` : `第 ${start}-${end} 行`;
		const path = relativePath(accessor, model.uri);
		sendToDsh(`来自 ${path}（${range}）：\n\n\`\`\`${model.getLanguageId()}\n${text}\n\`\`\`\n`);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFile',
			title: { value: 'Send Current File to DSH', original: '把当前文件发给 DSH' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		const editor = accessor.get(IEditorService).activeEditor;
		const resource = editor?.resource;
		if (resource === undefined) {
			throw new Error('当前没有打开的文件。');
		}
		const path = relativePath(accessor, resource);
		sendToDsh(`当前文件：${path}\n`);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiagnostics',
			title: { value: 'Send Problems to DSH', original: '把当前文件的报错发给 DSH' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		const resource = accessor.get(IEditorService).activeEditor?.resource;
		if (resource === undefined) {
			throw new Error('当前没有打开的文件。');
		}
		const markers = accessor.get(IMarkerService).read({ resource, ignoreResourceFilters: true });
		const relevant = markers.filter(marker => marker.severity === MarkerSeverity.Error || marker.severity === MarkerSeverity.Warning);
		if (relevant.length === 0) {
			throw new Error('当前文件没有错误或警告。');
		}
		const path = relativePath(accessor, resource);
		const lines = relevant.slice(0, 20).map(marker => `- 第 ${marker.startLineNumber} 行 [${marker.severity === MarkerSeverity.Error ? '错误' : '警告'}] ${marker.message}`);
		const more = relevant.length > 20 ? `\n（还有 ${relevant.length - 20} 条未列出）` : '';
		sendToDsh(`来自 ${path} 的问题：\n${lines.join('\n')}${more}\n`);
	}
});
