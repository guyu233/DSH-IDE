/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable, MutableDisposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { DSH_CONNECTION_LABELS_ZH } from '../../../../../platform/dsh/common/dshConnectionRecovery.js';
import { DshConnectionPhase, IDshConnectionService } from '../../../../services/dshConnection/common/dshConnection.js';
import { IStatusbarEntry, IStatusbarEntryAccessor, IStatusbarService, StatusbarAlignment } from '../../../../services/statusbar/browser/statusbar.js';
import { mainWindow } from '../../../../../base/browser/window.js';

const STATUS_ID = 'status.dsh.connection';
/** Left side, near product/SCM — Desktop Settings-adjacent visibility without living in the sidebar. */
const STATUS_PRIORITY = 100;
const RECONNECT_COMMAND = 'dsh.connection.reconnect';
const L = DSH_CONNECTION_LABELS_ZH;
const DOT_TICK_MS = 500;

/**
 * Desktop ConnectionIndicator copy, in the workbench status bar:
 * silent until the first outage; yellow retry / connecting; green recovered (~2s).
 */
class DshStatusBarContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dsh.statusBar';

	private readonly entry = this._register(new MutableDisposable<IStatusbarEntryAccessor>());
	/** After the first disconnect (or peer/shell failure), chrome may announce. */
	private announce = false;
	private dotCount = 0;
	private dotTimer: number | undefined;

	constructor(
		@IStatusbarService private readonly statusbarService: IStatusbarService,
		@IDshConnectionService private readonly connectionService: IDshConnectionService,
	) {
		super();

		this._register(this.connectionService.onDidChangeState(() => this.onConnectionState()));
		this._register({ dispose: () => this.stopDots() });
		this.onConnectionState();
	}

	private onConnectionState(): void {
		const { phase } = this.connectionService.state;
		if (phase === 'disconnected') {
			this.announce = true;
		}
		if (phase === 'connecting' && this.announce) {
			this.startDots();
		} else {
			this.stopDots();
		}
		this.render();
	}

	private startDots(): void {
		if (this.dotTimer !== undefined) {
			return;
		}
		this.dotCount = 0;
		this.dotTimer = mainWindow.setInterval(() => {
			this.dotCount = (this.dotCount + 1) % 4;
			this.render();
		}, DOT_TICK_MS);
	}

	private stopDots(): void {
		if (this.dotTimer === undefined) {
			return;
		}
		mainWindow.clearInterval(this.dotTimer);
		this.dotTimer = undefined;
		this.dotCount = 0;
	}

	private render(): void {
		const { phase, message, detail, rung } = this.connectionService.state;

		// First boot / healthy session: silent (Desktop ConnectionIndicator).
		if (!this.announce || phase === 'live') {
			this.entry.clear();
			return;
		}

		const tooltip = rung ? `${detail ?? ''} [${rung}]`.trim() : detail;
		const props = this.buildEntry(phase, message, tooltip);
		if (!this.entry.value) {
			this.entry.value = this.statusbarService.addEntry(
				props,
				STATUS_ID,
				StatusbarAlignment.LEFT,
				STATUS_PRIORITY,
			);
		} else {
			this.entry.value.update(props);
		}
	}

	private buildEntry(
		phase: DshConnectionPhase,
		message: string | undefined,
		detail: string | undefined,
	): IStatusbarEntry {
		const clickable = phase === 'disconnected' || phase === 'connecting';
		let text: string;
		let kind: IStatusbarEntry['kind'];

		if (phase === 'connecting') {
			text = `$(sync~spin) ${message ?? L.connecting}${'.'.repeat(this.dotCount)}`;
			kind = 'warning';
		} else if (phase === 'recovered') {
			text = `$(check) ${message ?? L.connected}`;
			kind = 'remote';
		} else {
			text = `$(warning) ${message ?? L.error}`;
			kind = 'warning';
		}

		return {
			name: localize('dsh.connection.name', "DSH Connection"),
			text,
			ariaLabel: detail
				?? (phase === 'connecting'
					? L.restart
					: phase === 'recovered'
						? L.connected
						: L.reconnect),
			tooltip: detail ?? message ?? text,
			kind,
			command: clickable ? RECONNECT_COMMAND : undefined,
			role: 'status',
		};
	}
}

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: RECONNECT_COMMAND,
			title: { value: L.reconnect, original: L.reconnect },
			f1: false,
		});
	}
	run(accessor: ServicesAccessor): void {
		accessor.get(IDshConnectionService).reconnect();
	}
});

registerWorkbenchContribution2(DshStatusBarContribution.ID, DshStatusBarContribution, WorkbenchPhase.AfterRestored);
