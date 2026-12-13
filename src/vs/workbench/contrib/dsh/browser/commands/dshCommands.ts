/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Schemas } from '../../../../../base/common/network.js';
import { dirname } from '../../../../../base/common/resources.js';
import { URI } from '../../../../../base/common/uri.js';
import { EditorContextKeys } from '../../../../../editor/common/editorContextKeys.js';
import { localize2 } from '../../../../../nls.js';
import { Action2, MenuId, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { ResourceContextKey } from '../../../../common/contextkeys.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { ExplorerFolderContext } from '../../../files/common/files.js';
import { IExplorerService } from '../../../files/browser/files.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ITerminalInstance, ITerminalService } from '../../../terminal/browser/terminal.js';
import { TerminalContextMenuGroup } from '../../../terminal/browser/terminalMenus.js';
import {
	absolutePathLabel,
	activeResource,
	readDiagnostics,
	readSelection,
} from '../capabilities/dshIdeContext.js';
import {
	attachFileReferenceIntoDsh,
	attachNamedQuoteIntoDsh,
	attachSelectionIntoDsh,
	resourceUriFromArgs,
	resolveAttachServices,
} from './dshCompose.js';

/**
 * Explicit attach (§1.1): user pins IDE facts into the DSH composer.
 * File / folder → Reference Chip; selection → Chip + Quote;
 * Diagnostics / Diff / Terminal → Quote (+ file chip when there is one path).
 *
 * Expected empty states notify (Info) instead of throwing — Action2 turns
 * throws into error toasts that look like product bugs when the user simply
 * has no selection / SCM / terminal output yet.
 */

const TERMINAL_SCROLLBACK_LINES = 80;
const DIFF_PATCH_FILE_CAP = 4;
const DIFF_PATCH_LINE_CAP = 120;

const FILE_SCHEME = ContextKeyExpr.or(
	ResourceContextKey.Scheme.isEqualTo(Schemas.file),
	ResourceContextKey.Scheme.isEqualTo(Schemas.vscodeRemote),
	ResourceContextKey.Scheme.isEqualTo(Schemas.untitled),
);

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

function resolveFolderUri(accessor: ServicesAccessor, ...args: unknown[]): URI | undefined {
	const fromArgs = resourceUriFromArgs(accessor, ...args);
	if (fromArgs !== undefined) {
		const explorer = accessor.get(IExplorerService);
		const hit = explorer.getContext(true).find(item => item.resource.toString() === fromArgs.toString());
		if (hit?.isDirectory) {
			return fromArgs;
		}
		if (hit === undefined) {
			// Menu may pass a folder URI without refreshing explorer context.
			return fromArgs;
		}
	}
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
			title: localize2('dsh.sendSelection', 'Add Selection to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: [{
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 1,
				when: EditorContextKeys.hasNonEmptySelection,
			}],
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const attachServices = resolveAttachServices(accessor);
		try {
			const facts = readSelection(accessor.get(IWorkspaceContextService), accessor.get(ICodeEditorService));
			if (facts.empty) {
				accessor.get(INotificationService).info('当前没有选中任何内容。');
				return;
			}
			await attachSelectionIntoDsh(attachServices, facts);
		} catch (error) {
			accessor.get(INotificationService).info(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFile',
			title: localize2('dsh.sendFile', 'Add File to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: [{
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 2,
				when: ContextKeyExpr.and(EditorContextKeys.hasNonEmptySelection.negate(), FILE_SCHEME),
			}, {
				id: MenuId.ExplorerContext,
				group: '5_dsh',
				order: 1,
				when: ContextKeyExpr.and(ExplorerFolderContext.negate(), FILE_SCHEME),
			}, {
				id: MenuId.EditorTitleContext,
				group: '2_dsh',
				order: 1,
				when: FILE_SCHEME,
			}],
		});
	}

	async run(accessor: ServicesAccessor, ...args: unknown[]): Promise<void> {
		const attachServices = resolveAttachServices(accessor);
		try {
			const resource = resourceUriFromArgs(accessor, ...args)
				?? activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
			const path = absolutePathLabel(accessor.get(IWorkspaceContextService), resource);
			await attachFileReferenceIntoDsh(attachServices, { path, kind: 'file' });
		} catch (error) {
			accessor.get(INotificationService).info(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFolder',
			title: localize2('dsh.sendFolder', 'Add Folder to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.ExplorerContext,
				group: '5_dsh',
				order: 1,
				when: ContextKeyExpr.and(ExplorerFolderContext, FILE_SCHEME),
			},
		});
	}

	async run(accessor: ServicesAccessor, ...args: unknown[]): Promise<void> {
		const attachServices = resolveAttachServices(accessor);
		const folder = resolveFolderUri(accessor, ...args);
		if (folder === undefined) {
			accessor.get(INotificationService).info('没有可附加的文件夹：请在资源管理器选中目录，或打开工作区文件。');
			return;
		}
		const path = absolutePathLabel(accessor.get(IWorkspaceContextService), folder);
		await attachFileReferenceIntoDsh(attachServices, { path, kind: 'folder' });
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiagnostics',
			title: localize2('dsh.sendDiagnostics', 'Add Diagnostics to DSH (@Diagnostics)'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 3,
				when: FILE_SCHEME,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const attachServices = resolveAttachServices(accessor);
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
			const body = `${lines.join('\n')}${more}`;
			const path = absolutePathLabel(accessor.get(IWorkspaceContextService), resource);
			// G3: Quote activate needs true path + `L…` detail (QuotePreview lineRangeFromQuoteSummary).
			const first = report.items[0]!;
			const last = report.items[report.items.length - 1]!;
			const lineStart = first.startLine;
			const lineEnd = last.startLine >= lineStart ? last.startLine : lineStart;
			const range = lineStart === lineEnd ? `${lineStart}` : `${lineStart}-${lineEnd}`;
			await attachNamedQuoteIntoDsh(
				attachServices,
				body,
				{
					label: `Diagnostics (${report.items.length})`,
					title: path,
					detail: `L${range}`,
					body: lines[0] ?? path,
				},
				{ path, kind: 'file', lineStart, lineEnd },
			);
		} catch (error) {
			accessor.get(INotificationService).info(error instanceof Error ? error.message : String(error));
		}
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiff',
			title: localize2('dsh.sendDiff', 'Add Working Tree Diff to DSH (@Diff)'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const attachServices = resolveAttachServices(accessor);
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
					const path = absolutePathLabel(workspace, resource.sourceUri);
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
		const body = `${blocks.join('\n\n')}${patchSection}`;
		await attachNamedQuoteIntoDsh(attachServices, body, {
			label: `Diff (${blocks.length})`,
			title: 'Working tree',
			detail: `${patchTargets.length} file(s)`,
			body: blocks[0]?.split('\n', 1)[0] ?? 'diff',
		});
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendTerminal',
			title: localize2('dsh.sendTerminal', 'Add Terminal Output to DSH (@Terminal)'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.TerminalInstanceContext,
				group: TerminalContextMenuGroup.Chat,
				order: 1,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const attachServices = resolveAttachServices(accessor);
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
		const cwd = instance.cwd ? `cwd=${instance.cwd}` : undefined;
		await attachNamedQuoteIntoDsh(attachServices, text, {
			label: instance.title,
			title: `Terminal · ${instance.title}`,
			detail: cwd ? `${source} · ${cwd}` : source,
			body: text.trim().split(/\r?\n/, 1)[0] ?? text.slice(0, 80),
		});
	}
});

/**
 * Line-oriented unified diff (Myers O(ND) for moderate files). Caps output
 * length so composer quotes stay usable.
 */
function truncateUnifiedHint(path: string, original: string, modified: string, maxLines: number): string {
	const before = original.split(/\r?\n/);
	const after = modified.split(/\r?\n/);
	const hunks = computeUnifiedHunks(before, after, maxLines);
	const lines: string[] = [
		'```diff',
		`--- a/${path}`,
		`+++ b/${path}`,
		...hunks,
		'```',
	];
	return lines.join('\n');
}

function computeUnifiedHunks(before: string[], after: string[], maxLines: number): string[] {
	const edits = myersDiff(before, after);
	const out: string[] = [];
	let oldLine = 1;
	let newLine = 1;
	let i = 0;
	while (i < edits.length && out.length < maxLines) {
		const kind = edits[i].kind;
		if (kind === 'equal') {
			oldLine++;
			newLine++;
			i++;
			continue;
		}
		const hunkStartOld = oldLine;
		const hunkStartNew = newLine;
		const body: string[] = [];
		let removed = 0;
		let added = 0;
		while (i < edits.length && edits[i].kind !== 'equal' && body.length + out.length < maxLines) {
			const edit = edits[i++];
			if (edit.kind === 'remove') {
				body.push(`-${edit.line}`);
				removed++;
				oldLine++;
			} else if (edit.kind === 'add') {
				body.push(`+${edit.line}`);
				added++;
				newLine++;
			}
		}
		out.push(`@@ -${hunkStartOld},${removed} +${hunkStartNew},${added} @@`);
		out.push(...body);
	}
	if (i < edits.length) {
		out.push(`… (truncated at ${maxLines} lines)`);
	}
	if (out.length === 0) {
		out.push('@@ no textual changes @@');
	}
	return out;
}

type DiffEdit =
	| { readonly kind: 'equal'; readonly line: string }
	| { readonly kind: 'add'; readonly line: string }
	| { readonly kind: 'remove'; readonly line: string };

/** Shortest-edit script via Myers for line arrays (bounded for composer use). */
function myersDiff(a: string[], b: string[]): DiffEdit[] {
	const n = a.length;
	const m = b.length;
	if (n + m > 8000) {
		// Degenerate to prefix/suffix dump for huge files.
		const edits: DiffEdit[] = [];
		for (const line of a.slice(0, 200)) {
			edits.push({ kind: 'remove', line });
		}
		for (const line of b.slice(0, 200)) {
			edits.push({ kind: 'add', line });
		}
		return edits;
	}
	const max = n + m;
	const v = new Int32Array(2 * max + 1);
	const trace: Int32Array[] = [];
	v[max + 1] = 0;
	outer: for (let d = 0; d <= max; d++) {
		const snap = new Int32Array(v);
		trace.push(snap);
		for (let k = -d; k <= d; k += 2) {
			let x: number;
			if (k === -d || (k !== d && v[max + k - 1] < v[max + k + 1])) {
				x = v[max + k + 1];
			} else {
				x = v[max + k - 1] + 1;
			}
			let y = x - k;
			while (x < n && y < m && a[x] === b[y]) {
				x++;
				y++;
			}
			v[max + k] = x;
			if (x >= n && y >= m) {
				break outer;
			}
		}
	}

	const edits: DiffEdit[] = [];
	let x = n;
	let y = m;
	for (let d = trace.length - 1; d >= 0; d--) {
		const vPrev = d === 0 ? undefined : trace[d - 1];
		const k = x - y;
		let prevK: number;
		if (d === 0) {
			prevK = 0;
		} else if (k === -d || (k !== d && vPrev![max + k - 1] < vPrev![max + k + 1])) {
			prevK = k + 1;
		} else {
			prevK = k - 1;
		}
		const prevX = d === 0 ? 0 : vPrev![max + prevK];
		const prevY = prevX - prevK;
		while (x > prevX && y > prevY) {
			edits.push({ kind: 'equal', line: a[x - 1] });
			x--;
			y--;
		}
		if (d === 0) {
			break;
		}
		if (x === prevX) {
			edits.push({ kind: 'add', line: b[y - 1] });
			y--;
		} else {
			edits.push({ kind: 'remove', line: a[x - 1] });
			x--;
		}
	}
	edits.reverse();
	return edits;
}
