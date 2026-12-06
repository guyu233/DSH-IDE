/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { addDisposableListener, getActiveWindow } from '../../../../../base/browser/dom.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';

/** CustomEvent name for DSH→IDE human UI commands (not model tools). */
export const DSH_IDE_COMMAND_EVENT = 'dsh-ide:command';

interface IDshIdeCommandDetail {
	readonly id?: unknown;
	readonly args?: unknown;
}

/**
 * Runs workbench commands requested from the DSH client (`__DSH_IDE__.runCommand`
 * / `dsh-ide:command`). Human-UI only — explorer, terminal, SCM, browser, rightbar.
 */
export class DshIdeCommandBridgeContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshIdeCommandBridge';

	constructor(
		@ICommandService private readonly commandService: ICommandService,
		@ILogService private readonly logService: ILogService,
	) {
		super();
		const win = getActiveWindow();
		this._register(addDisposableListener(win, DSH_IDE_COMMAND_EVENT, (event: Event) => {
			const detail = (event as CustomEvent<IDshIdeCommandDetail>).detail;
			const id = typeof detail?.id === 'string' ? detail.id.trim() : '';
			if (!id) {
				return;
			}
			const args = Array.isArray(detail.args) ? detail.args : [];
			void this.commandService.executeCommand(id, ...args).catch(error => {
				this.logService.warn(`[dsh-ide] command failed: ${id}`, error);
			});
		}));
	}
}

registerWorkbenchContribution2(DshIdeCommandBridgeContribution.ID, DshIdeCommandBridgeContribution, WorkbenchPhase.AfterRestored);
