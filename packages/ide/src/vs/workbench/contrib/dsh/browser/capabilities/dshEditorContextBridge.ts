/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { addDisposableListener, getActiveWindow } from '../../../../../base/browser/dom.js';
import { RunOnceScheduler } from '../../../../../base/common/async.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IDshMainService } from '../../../../../platform/dsh/common/dshProtocol.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { EditorResourceAccessor, SideBySideEditor } from '../../../../common/editor.js';
import { absolutePathLabel } from './dshIdeContext.js';

/** Sync query from `__DSH_IDE__.getEditorContext()` (same-window Canvas). */
export const DSH_IDE_QUERY_EDITOR_CONTEXT_EVENT = 'dsh-ide:query-editor-context';
/** Push when the active editor / cursor / selection changes (same-window + Host dirty). */
export const DSH_IDE_EDITOR_CONTEXT_EVENT = 'dsh-ide:editor-context';

/** Coalesce Host dirty notifies; matches auto-context CONTEXT_DIRTY_MIN_MS. */
const HOST_DIRTY_NOTIFY_MS = 400;

export interface IDshEditorContextSnapshot {
	readonly activeFile?: string;
	readonly cursor?: { readonly line: number; readonly column: number };
	readonly selection?: {
		readonly startLine: number;
		readonly startColumn: number;
		readonly endLine: number;
		readonly endColumn: number;
	};
	readonly openEditors: readonly string[];
	readonly folders: readonly { readonly name: string; readonly path: string }[];
}

interface IQueryDetail {
	snapshot?: IDshEditorContextSnapshot;
}

/**
 * Publishes live editor short-facts for the same-window `__DSH_IDE__` bridge
 * and keeps a cache for sync queries (VS Code–like “editor knows Conversation”).
 */
export class DshEditorContextBridgeContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshEditorContextBridge';

	private cache: IDshEditorContextSnapshot = { openEditors: [], folders: [] };
	private readonly publish: RunOnceScheduler;
	private readonly hostDirty: RunOnceScheduler;

	constructor(
		@IWorkspaceContextService private readonly workspace: IWorkspaceContextService,
		@ICodeEditorService private readonly codeEditorService: ICodeEditorService,
		@IEditorService private readonly editorService: IEditorService,
		@IDshMainService private readonly dshMainService: IDshMainService,
		@ILogService private readonly logService: ILogService,
	) {
		super();
		this.publish = this._register(new RunOnceScheduler(() => this.refreshAndBroadcast(), 80));
		this.hostDirty = this._register(new RunOnceScheduler(() => {
			void this.dshMainService.notifyIde({ kind: 'ide.context.dirty' }).catch(error => {
				const message = error instanceof Error ? error.message : String(error);
				this.logService.trace(`[dsh] context dirty notify: ${message}`);
			});
		}, HOST_DIRTY_NOTIFY_MS));
		const win = getActiveWindow();
		this._register(addDisposableListener(win, DSH_IDE_QUERY_EDITOR_CONTEXT_EVENT, (event: Event) => {
			const detail = (event as CustomEvent<IQueryDetail>).detail;
			if (detail && typeof detail === 'object') {
				detail.snapshot = this.cache;
			}
		}));
		this._register(this.editorService.onDidActiveEditorChange(() => this.publish.schedule()));
		this._register(this.editorService.onDidVisibleEditorsChange(() => this.publish.schedule()));
		this._register(this.workspace.onDidChangeWorkspaceFolders(() => this.publish.schedule()));
		this._register(this.codeEditorService.onCodeEditorAdd(editor => {
			this._register(editor.onDidChangeCursorPosition(() => this.publish.schedule()));
			this._register(editor.onDidChangeCursorSelection(() => this.publish.schedule()));
		}));
		for (const editor of this.codeEditorService.listCodeEditors()) {
			this._register(editor.onDidChangeCursorPosition(() => this.publish.schedule()));
			this._register(editor.onDidChangeCursorSelection(() => this.publish.schedule()));
		}
		this.refreshAndBroadcast();
	}

	private refreshAndBroadcast(): void {
		this.cache = this.readSnapshot();
		getActiveWindow().dispatchEvent(new CustomEvent(DSH_IDE_EDITOR_CONTEXT_EVENT, {
			detail: this.cache,
		}));
		this.hostDirty.schedule();
	}

	private readSnapshot(): IDshEditorContextSnapshot {
		const folders = this.workspace.getWorkspace().folders.map(folder => ({
			name: folder.name,
			path: folder.uri.fsPath || folder.uri.toString(),
		}));
		const openEditors: string[] = [];
		for (const editor of this.editorService.visibleEditors) {
			const resource = EditorResourceAccessor.getOriginalUri(editor, { supportSideBySide: SideBySideEditor.PRIMARY })
				?? editor.resource;
			if (resource === undefined) {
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

		let activeFile: string | undefined;
		let cursor: IDshEditorContextSnapshot['cursor'];
		let selection: IDshEditorContextSnapshot['selection'];
		const codeEditor = this.codeEditorService.getActiveCodeEditor()
			?? this.codeEditorService.getFocusedCodeEditor();
		const model = codeEditor?.getModel();
		if (model && codeEditor) {
			activeFile = absolutePathLabel(this.workspace, model.uri);
			const position = codeEditor.getPosition();
			if (position) {
				cursor = { line: position.lineNumber, column: position.column };
			}
			const range = codeEditor.getSelection();
			if (range && !range.isEmpty()) {
				selection = {
					startLine: range.startLineNumber,
					startColumn: range.startColumn,
					endLine: range.endLineNumber,
					endColumn: range.endColumn,
				};
			}
		}

		return { folders, activeFile, cursor, selection, openEditors };
	}
}

registerWorkbenchContribution2(DshEditorContextBridgeContribution.ID, DshEditorContextBridgeContribution, WorkbenchPhase.AfterRestored);
