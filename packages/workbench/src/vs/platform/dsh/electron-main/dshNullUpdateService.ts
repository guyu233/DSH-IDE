/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * W2.5 Q49② main assembly root: null IUpdateService (Q37 — no built-in
 * auto-update; updates follow the DSH plugin install flow).
 *
 * The stock per-platform update services are not registered in this build.
 * Every IUpdateService consumer (update channel, NotAvailableUpdateDialog,
 * unattended-restart wiring) gets a disabled, inert service.
 */
import { Event } from '../../../base/common/event.js';
import { IUpdateService, State, StateType } from '../../update/common/update.js';
import type { IQuitAndInstallOptions } from '../../update/common/update.js';

export class DshNullUpdateService implements IUpdateService {

	declare readonly _serviceBrand: undefined;

	readonly onStateChange: Event<State> = Event.None;
	readonly state: State = { type: StateType.Disabled, reason: 1 };

	async checkForUpdates(): Promise<void> { /* no-op (Q37) */ }
	async downloadUpdate(): Promise<void> { /* no-op (Q37) */ }
	async applyUpdate(): Promise<void> { /* no-op (Q37) */ }
	async quitAndInstall(_options?: IQuitAndInstallOptions): Promise<void> { /* no-op (Q37) */ }
	async isLatestVersion(): Promise<boolean | undefined> { return undefined; }
	async _applySpecificUpdate(): Promise<void> { /* no-op (Q37) */ }
	async setInternalOrg(): Promise<void> { /* no-op (Q37) */ }
	async setEarlyStagingDefault(): Promise<void> { /* no-op (Q37) */ }
}
