/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { addDisposableListener, getActiveWindow } from '../../../../../base/browser/dom.js';
import { CommandsRegistry, ICommandService } from '../../../../../platform/commands/common/commands.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';

/** CustomEvent name for DSH→IDE human UI commands (not model tools). */
export const DSH_IDE_COMMAND_EVENT = 'dsh-ide:command';
/** Sync probe for `__DSH_IDE__.hasCommand`. */
export const DSH_IDE_HAS_COMMAND_EVENT = 'dsh-ide:has-command';
/**
 * IDE→DSH receipt for one `dsh-ide:command` request (IDE-DEF-33). The request
 * carries an opaque `requestId`; this event echoes it back with the outcome so a
 * caller can tell "command not found / threw" from "worked" instead of assuming
 * dispatch succeeded.
 */
export const DSH_IDE_COMMAND_ACK_EVENT = 'dsh-ide:command-ack';

interface IDshIdeCommandDetail {
	readonly id?: unknown;
	readonly args?: unknown;
	/** Opaque caller token echoed on {@link DSH_IDE_COMMAND_ACK_EVENT}. */
	readonly requestId?: unknown;
}

interface IDshIdeCommandAckDetail {
	readonly requestId: string;
	readonly id: string;
	readonly ok: boolean;
	readonly error?: string;
}

interface IDshIdeHasCommandDetail {
	id?: unknown;
	ok?: boolean;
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
			const requestId = typeof detail.requestId === 'string' ? detail.requestId : '';
			const ack = (ok: boolean, error?: unknown): void => {
				if (requestId === '') {
					return;
				}
				const ackDetail: IDshIdeCommandAckDetail = ok
					? { requestId, id, ok }
					: { requestId, id, ok, error: error instanceof Error ? error.message : String(error) };
				win.dispatchEvent(new win.CustomEvent<IDshIdeCommandAckDetail>(DSH_IDE_COMMAND_ACK_EVENT, { detail: ackDetail }));
			};
			if (CommandsRegistry.getCommand(id) === undefined) {
				this.logService.warn(`[dsh-ide] command not found: ${id}`);
				ack(false, `command not found: ${id}`);
				return;
			}
			void this.commandService.executeCommand(id, ...args).then(
				() => ack(true),
				error => {
					this.logService.warn(`[dsh-ide] command failed: ${id}`, error);
					ack(false, error);
				}
			);
		}));
		this._register(addDisposableListener(win, DSH_IDE_HAS_COMMAND_EVENT, (event: Event) => {
			const detail = (event as CustomEvent<IDshIdeHasCommandDetail>).detail;
			if (!detail || typeof detail !== 'object') {
				return;
			}
			const id = typeof detail.id === 'string' ? detail.id.trim() : '';
			detail.ok = id.length > 0 && CommandsRegistry.getCommand(id) !== undefined;
		}));
	}
}

registerWorkbenchContribution2(DshIdeCommandBridgeContribution.ID, DshIdeCommandBridgeContribution, WorkbenchPhase.AfterRestored);
