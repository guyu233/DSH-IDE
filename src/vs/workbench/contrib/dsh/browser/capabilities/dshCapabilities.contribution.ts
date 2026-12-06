/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IModelService } from '../../../../../editor/common/services/model.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IDshMainService } from '../../../../../platform/dsh/common/dshProtocol.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { ITextFileService } from '../../../../services/textfile/common/textfiles.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ITerminalService } from '../../../terminal/browser/terminal.js';
import { DshCapabilityHandlers } from './dshCapabilityHandlers.js';

/**
 * Long-polls the Host reverse inbox and runs IDE capability handlers.
 * Ticket stays in the main process (`IDshMainService`).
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
		@ISCMService scmService: ISCMService,
		@ICommandService commandService: ICommandService,
		@ITerminalService terminalService: ITerminalService,
		@IFileService fileService: IFileService,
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
			scmService,
			commandService,
			terminalService,
			fileService,
		);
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
					this.logService.trace(`[dsh] capability poll: ${message}`);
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
