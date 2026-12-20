/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { dirname } from '../../../../../base/common/resources.js';
import { Schemas } from '../../../../../base/common/network.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { ResourceContextKey } from '../../../../common/contextkeys.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IExplorerService } from '../../../files/browser/files.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ITerminalInstance, ITerminalService } from '../../../terminal/browser/terminal.js';
import { getSearchView } from '../../../search/browser/searchActionsBase.js';
import {
	isSearchTreeFileMatch,
	isSearchTreeMatch,
} from '../../../search/browser/searchTreeModel/searchTreeCommon.js';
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
 * Wave 4 (WB-Q6 / WB-Q24): one "加入当前 DSH 会话" implementation shared by
 * `dsh.addToSession` and the retained `dsh.send*` command ids.
 *
 * - selection → ONE line-numbered file reference (`@path#Lx-Ly`), no Quote
 *   (IDE-DEF-24); explicit file/folder/diagnostics/diff/terminal keep their
 *   existing payload shape (Diagnostics/Diff/Terminal still use atomic
 *   Chip+Quote via `attachNamedQuoteIntoDsh`).
 * - `dsh.addToSession` auto-detects the source from focus: terminal → terminal
 *   output, search result → search match, editor selection → selection,
 *   editor diagnostics → diagnostics, otherwise active file.
 */

export const DSH_ADD_TO_SESSION_COMMAND_ID = 'dsh.addToSession';

const TERMINAL_SCROLLBACK_LINES = 80;
const DIFF_PATCH_FILE_CAP = 4;
const DIFF_PATCH_LINE_CAP = 120;

export const FILE_SCHEME = ContextKeyExpr.or(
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

export async function addSelectionToSession(accessor: ServicesAccessor): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
	try {
		const facts = readSelection(accessor.get(IWorkspaceContextService), accessor.get(ICodeEditorService));
		if (facts.empty) {
			notification.info('当前没有选中任何内容。');
			return;
		}
		await attachSelectionIntoDsh(attachServices, facts);
	} catch (error) {
		notification.info(error instanceof Error ? error.message : String(error));
	}
}

export async function addFileToSession(accessor: ServicesAccessor, ...args: unknown[]): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
	try {
		const resource = resourceUriFromArgs(accessor, ...args)
			?? activeResource(accessor.get(IEditorService), accessor.get(ICodeEditorService));
		const path = absolutePathLabel(accessor.get(IWorkspaceContextService), resource);
		await attachFileReferenceIntoDsh(attachServices, { path, kind: 'file' });
	} catch (error) {
		notification.info(error instanceof Error ? error.message : String(error));
	}
}

export async function addFolderToSession(accessor: ServicesAccessor, ...args: unknown[]): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
	const folder = resolveFolderUri(accessor, ...args);
	if (folder === undefined) {
		notification.info('没有可附加的文件夹：请在资源管理器选中目录，或打开工作区文件。');
		return;
	}
	const path = absolutePathLabel(accessor.get(IWorkspaceContextService), folder);
	await attachFileReferenceIntoDsh(attachServices, { path, kind: 'folder' });
}

export async function addDiagnosticsToSession(accessor: ServicesAccessor): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
	const workspace = accessor.get(IWorkspaceContextService);
	const markerService = accessor.get(IMarkerService);
	const editorService = accessor.get(IEditorService);
	const codeEditorService = accessor.get(ICodeEditorService);
	try {
		const resource = activeResource(editorService, codeEditorService);
		const report = readDiagnostics(workspace, markerService, resource, 20);
		if (report.items.length === 0) {
			notification.info('当前文件没有错误或警告。');
			return;
		}
		const lines = report.items.map(item =>
			`- L${item.startLine} [${item.severity === 'error' ? 'error' : 'warning'}] ${item.message}`);
		const more = report.truncated ? `\n(…${report.count - report.items.length} more)` : '';
		const body = `${lines.join('\n')}${more}`;
		const path = absolutePathLabel(workspace, resource);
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
		notification.info(error instanceof Error ? error.message : String(error));
	}
}

export async function addDiffToSession(accessor: ServicesAccessor): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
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
		notification.info('工作区没有 SCM 改动可附加。');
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

export async function addTerminalToSession(accessor: ServicesAccessor): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
	const instance = accessor.get(ITerminalService).activeInstance;
	if (instance === undefined) {
		notification.info('当前没有活动终端。');
		return;
	}
	const text = recentTerminalOutput(instance, TERMINAL_SCROLLBACK_LINES);
	if (text === undefined || text.trim().length === 0) {
		notification.info('终端没有可附加的输出（可先选中一段，或等有滚动缓冲后再试）。');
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

export async function addSearchToSession(accessor: ServicesAccessor): Promise<void> {
	const attachServices = resolveAttachServices(accessor);
	const notification = accessor.get(INotificationService);
	const workspace = accessor.get(IWorkspaceContextService);
	const viewsService = accessor.get(IViewsService);
	const editorService = accessor.get(IEditorService);
	const codeEditorService = accessor.get(ICodeEditorService);
	const searchView = getSearchView(viewsService);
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
		const facts = readSelection(workspace, codeEditorService);
		if (!facts.empty) {
			await attachSelectionIntoDsh(attachServices, facts);
			return;
		}
	} catch {
		// fall through
	}
	try {
		const resource = activeResource(editorService, codeEditorService);
		const path = absolutePathLabel(workspace, resource);
		await attachFileReferenceIntoDsh(attachServices, { path, kind: 'file' });
	} catch (error) {
		notification.info(error instanceof Error ? error.message : String(error));
	}
}

/**
 * Unified entry (WB-Q6): pick the payload from the current focus.
 * Terminal focused → terminal output; search result focused → search match;
 * editor selection → one line-numbered reference; editor diagnostics → the
 * diagnostics quote; otherwise the active file reference.
 */
export async function addToSession(accessor: ServicesAccessor): Promise<void> {
	const terminalService = accessor.get(ITerminalService);
	const viewsService = accessor.get(IViewsService);
	const codeEditorService = accessor.get(ICodeEditorService);
	const workspace = accessor.get(IWorkspaceContextService);
	const markerService = accessor.get(IMarkerService);
	const editorService = accessor.get(IEditorService);

	const terminal = terminalService.activeInstance;
	if (terminal !== undefined && terminal.hasFocus) {
		await addTerminalToSession(accessor);
		return;
	}
	const searchView = getSearchView(viewsService);
	const searchFocus = searchView?.getControl().getFocus()[0] ?? searchView?.getControl().getSelection().find(x => x !== null);
	if (searchFocus && (isSearchTreeMatch(searchFocus) || isSearchTreeFileMatch(searchFocus))) {
		await addSearchToSession(accessor);
		return;
	}
	try {
		const facts = readSelection(workspace, codeEditorService);
		if (!facts.empty) {
			await attachSelectionIntoDsh(resolveAttachServices(accessor), facts);
			return;
		}
	} catch {
		// no active editor selection
	}
	try {
		const resource = activeResource(editorService, codeEditorService);
		const report = readDiagnostics(workspace, markerService, resource, 20);
		if (report.items.length > 0) {
			await addDiagnosticsToSession(accessor);
			return;
		}
	} catch {
		// no diagnostics
	}
	await addFileToSession(accessor);
}

/**
 * Line-oriented unified diff (Myers O(ND) for moderate files). Caps output
 * length so composer quotes stay usable.
 */
export function truncateUnifiedHint(path: string, original: string, modified: string, maxLines: number): string {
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
