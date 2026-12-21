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
import { IDshMainService } from '../../../../../platform/dsh/common/dshProtocol.js';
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

/**
 * Long-polls the Host reverse inbox and runs IDE capability handlers.
 * Credentials stay in the main process (`IDshMainService`); explicit @Diff/@Terminal
 * attach is F1 compose (`dsh.send*`), not inbox capabilities.
 */
class DshCapabilitiesContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dsh.capabilities';

	private readonly handlers: DshCapabilityHandlers;
	private loopGeneration = 0;

	constructor(
		@IDshMainService private readonly dshMainService: IDshMainService,
		@ILogService private readonly logService: ILogService,
		@IWorkspaceContextService workspace: IWorkspaceContextService,
		@ICodeEditorService codeEditorService: ICodeEditorService,
		@IEditorService editorService: IEditorService,
		@IMarkerService markerService: IMarkerService,
		@ITextFileService textFileService: ITextFileService,
		@ITextModelService textModelService: ITextModelService,
		@IModelService modelService: IModelService,
		@ILanguageService languageService: ILanguageService,
		@ICommandService commandService: ICommandService,
		@IInstantiationService instantiationService: IInstantiationService,
		@IFileService fileService: IFileService,
		@ISearchViewModelWorkbenchService searchViewModelService: ISearchViewModelWorkbenchService,
		@ITestResultService testResultService: ITestResultService,
		@ISCMService scmService: ISCMService,
		@ITerminalService terminalService: ITerminalService,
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
		this.startLoop();
	}

	private startLoop(): void {
		const generation = ++this.loopGeneration;
		const run = async () => {
			while (generation === this.loopGeneration && !this._store.isDisposed) {
				try {
					const job = await this.dshMainService.pollCapability(25_000);
					if (generation !== this.loopGeneration || this._store.isDisposed) {
						return;
					}
					if (job === null) {
						continue;
					}
					try {
						const value = await this.handlers.execute(job.capability, job.args);
						await this.dshMainService.reportCapabilityResult({ id: job.id, ok: true, value });
					} catch (error) {
						const message = error instanceof Error ? error.message : String(error);
						this.logService.warn(`[dsh] capability ${job.capability} failed: ${message}`);
						await this.dshMainService.reportCapabilityResult({ id: job.id, ok: false, error: message });
					}
				} catch (error) {
					if (generation !== this.loopGeneration || this._store.isDisposed) {
						return;
					}
					const message = error instanceof Error ? error.message : String(error);
					// Warn (not trace): empty/offline polls are normal, but auth/IPC
					// failures must stay visible when diagnosing ide.* timeouts.
					this.logService.warn(`[dsh] capability poll: ${message}`);
					await sleep(2_000);
				}
			}
		};
		void run();
	}

	override dispose(): void {
		this.loopGeneration++;
		super.dispose();
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

registerWorkbenchContribution2(DshCapabilitiesContribution.ID, DshCapabilitiesContribution, WorkbenchPhase.AfterRestored);
