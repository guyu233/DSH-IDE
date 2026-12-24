/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IModelService } from '../../../../../editor/common/services/model.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { CommandsRegistry, ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { URI } from '../../../../../base/common/uri.js';
import { ipcRenderer } from '../../../../../base/parts/sandbox/electron-browser/globals.js';
import { DSH_BUFFERS_SNAPSHOT_CHANNEL, DSH_CAPABILITY_DISPATCH_CHANNEL, DSH_CAPABILITY_RESULT_CHANNEL, DSH_CAPABILITY_WORKER_READY_CHANNEL } from '../../../../../platform/dsh/common/dshProtocol.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { ITextFileService } from '../../../../services/textfile/common/textfiles.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ISearchViewModelWorkbenchService } from '../../../search/browser/searchTreeModel/searchViewModelWorkbenchService.js';
import { ITestResultService } from '../../../testing/common/testResultService.js';
import { ITerminalService } from '../../../terminal/browser/terminal.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import {
	DSH_IDE_NEW_TERMINAL_COMMAND_ID,
	DSH_IDE_OPEN_BROWSER_COMMAND_ID,
	DSH_IDE_OPEN_FILE_COMMAND_ID,
	DSH_IDE_SHOW_DIFF_COMMAND_ID,
	DSH_IDE_STAT_PATH_COMMAND_ID,
} from '../commands/dshIdeHumanCommands.js';
import { DshCapabilityHandlers } from './dshCapabilityHandlers.js';
import { relativePathLabel } from './dshIdeContext.js';
import { ILifecycleService } from '../../../../../workbench/services/lifecycle/common/lifecycle.js';

/**
 * Long-polls the Host reverse inbox and runs IDE capability handlers.
 * Credentials stay in the main process (`IDshMainService`); explicit @Diff/@Terminal
 * attach is F1 compose (`dsh.send*`), not inbox capabilities.
 */
class DshCapabilitiesContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dsh.capabilities';

	private readonly handlers: DshCapabilityHandlers;

	constructor(
		@ILogService private readonly logService: ILogService,
		@IWorkspaceContextService private readonly workspace: IWorkspaceContextService,
		@ICodeEditorService codeEditorService: ICodeEditorService,
		@IEditorService editorService: IEditorService,
		@IMarkerService markerService: IMarkerService,
		@ITextFileService private readonly textFileService: ITextFileService,
		@ITextModelService textModelService: ITextModelService,
		@IModelService private readonly modelService: IModelService,
		@ILanguageService languageService: ILanguageService,
		@ICommandService commandService: ICommandService,
		@IInstantiationService instantiationService: IInstantiationService,
		@IFileService fileService: IFileService,
		@ISearchViewModelWorkbenchService searchViewModelService: ISearchViewModelWorkbenchService,
		@ITestResultService testResultService: ITestResultService,
		@ISCMService scmService: ISCMService,
		@ITerminalService terminalService: ITerminalService,
		@ILifecycleService private readonly lifecycleService: ILifecycleService,
	) {
		super();
		this.handlers = new DshCapabilityHandlers(
			workspace,
			codeEditorService,
			editorService,
			markerService,
			textFileService,
			textModelService,
			modelService,
			languageService,
			commandService,
			instantiationService,
			fileService,
			searchViewModelService,
			testResultService,
			scmService,
			terminalService,
		);
		// Human-UI command bridge (same handlers as model ide.* inbox tools).
		this._register(CommandsRegistry.registerCommand(DSH_IDE_OPEN_FILE_COMMAND_ID, (_accessor, args?: unknown) =>
			this.handlers.execute('ide.openFile', args ?? {})
		));
		this._register(CommandsRegistry.registerCommand(DSH_IDE_SHOW_DIFF_COMMAND_ID, (_accessor, args?: unknown) =>
			this.handlers.execute('ide.showDiff', args ?? {})
		));
		this._register(CommandsRegistry.registerCommand(DSH_IDE_NEW_TERMINAL_COMMAND_ID, async (_accessor, args?: unknown) => {
			const cwd = typeof args === 'object' && args !== null && typeof (args as { cwd?: unknown }).cwd === 'string'
				? (args as { cwd: string }).cwd
				: undefined;
			if (cwd !== undefined && cwd.length > 0) {
				await commandService.executeCommand('workbench.action.terminal.newWithCwd', { cwd });
			} else {
				await commandService.executeCommand('workbench.action.terminal.new');
			}
			return { opened: true, cwd: cwd ?? null };
		}));
		// IDE-DEF-23: the drop bridge needs a real filesystem kind, because an
		// Explorer `file:` URI carries no trailing slash to infer a directory from.
		// Runs through `IFileService` (renderer-safe; no Node fs in the workbench).
		this._register(CommandsRegistry.registerCommand(DSH_IDE_OPEN_BROWSER_COMMAND_ID, async (_accessor, args?: unknown) => {
			const url = typeof args === 'object' && args !== null && typeof (args as { url?: unknown }).url === 'string'
				? (args as { url: string }).url
				: undefined;
			await commandService.executeCommand('workbench.action.browser.open', ...(url === undefined ? [] : [{ url }]));
			return { opened: true };
		}));
		this._register(CommandsRegistry.registerCommand(DSH_IDE_STAT_PATH_COMMAND_ID, async (_accessor, args?: unknown) => {
			const path = typeof args === 'object' && args !== null && typeof (args as { path?: unknown }).path === 'string'
				? (args as { path: string }).path
				: '';
			if (path.length === 0) {
				return { kind: 'missing' };
			}
			try {
				const stat = await fileService.stat(URI.file(path));
				return { kind: stat.isDirectory ? 'folder' : 'file' };
			} catch {
				return { kind: 'missing' };
			}
		}));
		// W3 bridge bus first-cut read-only command set (Q54, 08 §3.1).
		this._register(CommandsRegistry.registerCommand('dsh.ide.getEditorContext', async () => this.handlers.getEditorContextValue()));
		this._register(CommandsRegistry.registerCommand('dsh.ide.hasCommand', (_accessor, args?: unknown) => {
			const id = typeof args === 'object' && args !== null && typeof (args as { id?: unknown }).id === 'string'
				? (args as { id: string }).id.trim()
				: '';
			return { exists: id.length > 0 && CommandsRegistry.getCommand(id) !== undefined };
		}));
		this._register(CommandsRegistry.registerCommand('dsh.ide.getDiagnostics', async (_accessor, args?: unknown) => this.handlers.getDiagnosticsValue(args)));
		this.startDispatchListener();
	}

	private startDispatchListener(): void {
		// AO-17 P0 (plan 33 §5.3): the IDE main process is the single inbox consumer.
		// This window only runs jobs main routes to it (workerId win:<id>) and posts the
		// result back to main; credentials never enter the renderer.
		const onDispatch = (_event: unknown, job: unknown) => {
			if (!job || typeof job !== 'object') return;
			const { id, capability, args } = job as { id?: unknown; capability?: unknown; args?: unknown };
			if (typeof id !== 'string' || typeof capability !== 'string') return;
			void (async () => {
				try {
					const value = await this.handlers.execute(capability, args);
					ipcRenderer.send(DSH_CAPABILITY_RESULT_CHANNEL, { id, ok: true, value });
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					this.logService.warn(`[dsh] capability ${capability} failed: ${message}`);
					ipcRenderer.send(DSH_CAPABILITY_RESULT_CHANNEL, { id, ok: false, error: message });
				}
			})();
		};
		ipcRenderer.on(DSH_CAPABILITY_DISPATCH_CHANNEL, onDispatch);
		this._register({ dispose: () => ipcRenderer.removeListener(DSH_CAPABILITY_DISPATCH_CHANNEL, onDispatch) });
		ipcRenderer.send(DSH_CAPABILITY_WORKER_READY_CHANNEL);
		// AO-17 P1 (plan 33 ide.buffers): hand the open dirty-editor list to main before this window shuts down;
		// the windowless headless core reads that persisted snapshot and marks it stale.
		this._register(this.lifecycleService.onWillShutdown(() => {
			try {
				ipcRenderer.send(DSH_BUFFERS_SNAPSHOT_CHANNEL, { buffers: this.collectBuffersSnapshot(), workspace: this.workspace.getWorkspace().folders[0]?.uri.fsPath }); // AO-17 P1 batch 24: tag the snapshot with its workspace
			} catch (error) {
				this.logService.trace(`[dsh] buffers snapshot send failed: ${error instanceof Error ? error.message : String(error)}`);
			}
		}));
	}

	/** AO-17 P1: dirty text buffers snapshot (paths are workspace-relative like the ide.buffers handler). */
	private collectBuffersSnapshot(): { path: string; languageId: string; length: number; preview: string }[] {
		const items: { path: string; languageId: string; length: number; preview: string }[] = [];
		try {
			for (const model of this.modelService.getModels()) {
				if (!this.textFileService.isDirty(model.uri)) { continue; }
				const text = model.getValue();
				items.push({ path: relativePathLabel(this.workspace, model.uri), languageId: model.getLanguageId(), length: text.length, preview: text.length <= 400 ? text : `${text.slice(0, 400)}\n…` });
				if (items.length >= 40) { break; }
			}
		} catch { /* snapshot is best effort */ }
		return items;
	}

}

registerWorkbenchContribution2(DshCapabilitiesContribution.ID, DshCapabilitiesContribution, WorkbenchPhase.AfterRestored);
