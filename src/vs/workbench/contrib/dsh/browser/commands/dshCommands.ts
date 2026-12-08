/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { dirname } from '../../../../../base/common/resources.js';
import { URI } from '../../../../../base/common/uri.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { getDshClientBridge } from '../../../../services/dshSurface/common/dshClientBridge.js';
import { IExplorerService } from '../../../files/browser/files.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ITerminalInstance, ITerminalService } from '../../../terminal/browser/terminal.js';
import {
	activeResource,
	readDiagnostics,
	readSelection,
	relativePathLabel,
} from '../capabilities/dshIdeContext.js';

/**
 * Explicit attach (§1.1): user pins IDE facts into the DSH composer.
 * Same seam as Cursor @ mentions — not model tools.
 *
 * Expected empty states notify (Info) instead of throwing — Action2 turns
 * throws into error toasts that look like product bugs when the user simply
 * has no selection / SCM / terminal output yet.
 */

const TERMINAL_SCROLLBACK_LINES = 80;
const DIFF_PATCH_FILE_CAP = 4;
const DIFF_PATCH_LINE_CAP = 120;

function sendToDsh(accessor: ServicesAccessor, text: string): boolean {
	const api = getDshClientBridge();
	if (api === undefined || typeof api.compose !== 'function') {
		accessor.get(INotificationService).warn('DSH 面板还没有加载完成，先打开 Conversation（Ctrl/Cmd+L）再试。');
		return false;
	}
	if (!api.compose(text)) {
		accessor.get(INotificationService).warn('DSH 的输入框没有找到，先把 DSH 面板打开。');
		return false;
	}
	api.focus();
	return true;
}

function recentTerminalOutput(instance: ITerminalInstance, maxLines: number): string | undefined {
	const selection = instance.selection;
	if (selection !== undefined && selection.trim().length > 0) {
		return selection;
	}
	const xterm = instance.xterm;
	if (xterm === undefined) {
		return undefined;
	}
	const lines: string[] = [];
	for (const line of xterm.getBufferReverseIterator()) {
		lines.push(line);
		if (lines.length >= maxLines) {
			break;
		}
	}
	if (lines.length === 0) {
		return undefined;
	}
	return lines.reverse().join('\n').trimEnd();
}

function resolveFolderUri(accessor: ServicesAccessor): URI | undefined {
	const workspace = accessor.get(IWorkspaceContextService);
	const explorer = accessor.get(IExplorerService);
	const selected = explorer.getContext(true).find(item => item.isDirectory);
	if (selected !== undefined) {
		return selected.resource;
	}
	try {
		const resource = activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
		const folder = workspace.getWorkspaceFolder(resource);
		if (folder && (resource.toString() === folder.uri.toString() || dirname(resource).toString() === folder.uri.toString())) {
			return folder.uri;
		}
		return dirname(resource);
	} catch {
		const folders = workspace.getWorkspace().folders;
		if (folders.length === 0) {
			return undefined;
		}
		return folders[0].uri;
	}
}

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendSelection',
			title: { value: 'Add Selection to DSH (@Selection)', original: '把选区发给 DSH（@Selection）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		const facts = readSelection(accessor.get(IWorkspaceContextService), accessor.get(ICodeEditorService));
		if (facts.empty) {
			accessor.get(INotificationService).info('当前没有选中任何内容。');
			return;
		}
		const range = facts.startLine === facts.endLine
			? `L${facts.startLine}`
			: `L${facts.startLine}-${facts.endLine}`;
		sendToDsh(accessor, `@Selection ${facts.path} (${range})\n\n\`\`\`${facts.languageId}\n${facts.text}\n\`\`\`\n`);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFile',
			title: { value: 'Add Current File to DSH (@File)', original: '把当前文件发给 DSH（@File）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		try {
			const resource = activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
			const path = relativePathLabel(accessor.get(IWorkspaceContextService), resource);
			sendToDsh(accessor, `@File ${path}\n`);
		} catch (error) {
			accessor.get(INotificationService).info(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFolder',
			title: { value: 'Add Folder to DSH (@Folder)', original: '把文件夹发给 DSH（@Folder）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		const folder = resolveFolderUri(accessor);
		if (folder === undefined) {
			accessor.get(INotificationService).info('没有可附加的文件夹：请在资源管理器选中目录，或打开工作区文件。');
			return;
		}
		const path = relativePathLabel(accessor.get(IWorkspaceContextService), folder);
		sendToDsh(accessor, `@Folder ${path}/\n`);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiagnostics',
			title: { value: 'Add Diagnostics to DSH (@Diagnostics)', original: '把诊断发给 DSH（@Diagnostics）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		try {
			const resource = activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
			const report = readDiagnostics(
				accessor.get(IWorkspaceContextService),
				accessor.get(IMarkerService),
				resource,
				20,
			);
			if (report.items.length === 0) {
				accessor.get(INotificationService).info('当前文件没有错误或警告。');
				return;
			}
			const lines = report.items.map(item =>
				`- L${item.startLine} [${item.severity === 'error' ? 'error' : 'warning'}] ${item.message}`);
			const more = report.truncated ? `\n(…${report.count - report.items.length} more)` : '';
			sendToDsh(accessor, `@Diagnostics ${report.path}\n${lines.join('\n')}${more}\n`);
		} catch (error) {
			accessor.get(INotificationService).info(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiff',
			title: { value: 'Add Working Tree Diff to DSH (@Diff)', original: '把工作区改动发给 DSH（@Diff）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const workspace = accessor.get(IWorkspaceContextService);
		const scm = accessor.get(ISCMService);
		const textModelService = accessor.get(ITextModelService);
		const blocks: string[] = [];
		const patchTargets: { readonly uri: URI; readonly path: string; readonly provider: { getOriginalResource(uri: URI): Promise<URI | null> } }[] = [];

		for (const repository of scm.repositories) {
			const provider = repository.provider;
			const branch = provider.activeRepositoryName.get()
				?? provider.statusBarCommands.get()?.[0]?.title
				?? '(unknown branch)';
			const changes: string[] = [];
			for (const group of provider.groups) {
				for (const resource of group.resources) {
					const path = relativePathLabel(workspace, resource.sourceUri);
					changes.push(`- ${path} (${group.label})`);
					if (patchTargets.length < DIFF_PATCH_FILE_CAP) {
						patchTargets.push({ uri: resource.sourceUri, path, provider });
					}
				}
			}
			if (changes.length === 0) {
				continue;
			}
			blocks.push(`repo ${provider.label} @ ${branch}\n${changes.join('\n')}`);
		}
		if (blocks.length === 0) {
			accessor.get(INotificationService).info('工作区没有 SCM 改动可附加。');
			return;
		}

		const patchBlocks: string[] = [];
		for (const target of patchTargets) {
			try {
				const originalUri = await target.provider.getOriginalResource(target.uri);
				if (originalUri === null) {
					continue;
				}
				const [modifiedRef, originalRef] = await Promise.all([
					textModelService.createModelReference(target.uri),
					textModelService.createModelReference(originalUri),
				]);
				try {
					const modified = modifiedRef.object.textEditorModel.getValue();
					const original = originalRef.object.textEditorModel.getValue();
					if (modified === original) {
						continue;
					}
					const patch = truncateUnifiedHint(target.path, original, modified, DIFF_PATCH_LINE_CAP);
					if (patch.length > 0) {
						patchBlocks.push(patch);
					}
				} finally {
					modifiedRef.dispose();
					originalRef.dispose();
				}
			} catch {
				// Skip files that cannot be compared (binary / missing original).
			}
		}

		const patchSection = patchBlocks.length > 0
			? `\n\n### patches (first ${patchBlocks.length} file(s), truncated)\n${patchBlocks.join('\n\n')}`
			: '';
		sendToDsh(accessor, `@Diff\n${blocks.join('\n\n')}${patchSection}\n`);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendTerminal',
			title: { value: 'Add Terminal Output to DSH (@Terminal)', original: '把终端输出发给 DSH（@Terminal）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	run(accessor: ServicesAccessor): void {
		const instance = accessor.get(ITerminalService).activeInstance;
		if (instance === undefined) {
			accessor.get(INotificationService).info('当前没有活动终端。');
			return;
		}
		const text = recentTerminalOutput(instance, TERMINAL_SCROLLBACK_LINES);
		if (text === undefined || text.trim().length === 0) {
			accessor.get(INotificationService).info('终端没有可附加的输出（可先选中一段，或等有滚动缓冲后再试）。');
			return;
		}
		const source = instance.selection && instance.selection.trim().length > 0 ? 'selection' : `scrollback≤${TERMINAL_SCROLLBACK_LINES}`;
		const cwd = instance.cwd ? ` cwd=${instance.cwd}` : '';
		sendToDsh(accessor, `@Terminal ${instance.title}${cwd} (${source})\n\n\`\`\`\n${text}\n\`\`\`\n`);
	}
});

/** Compact before/after hint when a full unified diff is unavailable in-process. */
function truncateUnifiedHint(path: string, original: string, modified: string, maxLines: number): string {
	const before = original.split(/\r?\n/);
	const after = modified.split(/\r?\n/);
	const lines: string[] = [
		`\`\`\`diff`,
		`--- a/${path}`,
		`+++ b/${path}`,
		`@@ files ${before.length}→${after.length} lines @@`,
	];
	const removed = before.slice(0, Math.min(before.length, Math.floor(maxLines / 2))).map(l => `- ${l}`);
	const added = after.slice(0, Math.min(after.length, Math.floor(maxLines / 2))).map(l => `+ ${l}`);
	lines.push(...removed);
	if (before.length > removed.length) {
		lines.push(`- … (${before.length - removed.length} more)`);
	}
	lines.push(...added);
	if (after.length > added.length) {
		lines.push(`+ … (${after.length - added.length} more)`);
	}
	lines.push('```');
	return lines.join('\n');
}
