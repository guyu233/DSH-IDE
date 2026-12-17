/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ILogService } from '../../log/common/log.js';
import { IEnvironmentMainService } from '../../environment/electron-main/environmentMainService.js';
import { IWindowsMainService } from '../../windows/electron-main/windows.js';
import { DSH_IDE_NOTIFY_SURFACE_CLOSED, IDshIdeCapabilityJob, IDshIdeCapabilityResult, IDshIdeNotifyEvent, IDshLaunchResult, IDshMainService, IDshStatus } from '../common/dshProtocol.js';
import { dshLink } from './dshLink.js';

/**
 * Chrome-side EditorPeer client (status / raw request / launch / capability inbox).
 * Session CRUD stays inside the official DSH client — not duplicated here.
 */
export class DshMainService implements IDshMainService {

	declare readonly _serviceBrand: undefined;

	constructor(
		@ILogService private readonly logService: ILogService,
		@IEnvironmentMainService environmentMainService: IEnvironmentMainService,
		@IWindowsMainService windowsMainService: IWindowsMainService,
	) {
		// DSH-IDE ROOM: the IDE owns the fact that its surface is gone, the Host
		// persists it for `startupWindow: last`. Process exit alone is not enough —
		// on macOS the app outlives its last window. Main-process lifetime is the
		// intended lifetime of this subscription.
		if (environmentMainService.args['dsh-parent-pid']) {
			windowsMainService.onDidChangeWindowsCount(event => {
				if (event.newCount !== 0) {
					return;
				}
				void dshLink.notifyIde({ kind: DSH_IDE_NOTIFY_SURFACE_CLOSED }).catch(error => {
					this.logService.trace(`[dsh] surface close notify failed: ${error instanceof Error ? error.message : String(error)}`);
				});
			});
		}
	}

	async status(): Promise<IDshStatus> {
		const status = await dshLink.status();
		if (!status.reachable) {
			this.logService.trace(`[dsh] unreachable: ${status.detail ?? 'unknown'}`);
		}
		return status;
	}

	async request(method: string, args: unknown, timeoutMs?: number): Promise<unknown> {
		return dshLink.request(method, args, timeoutMs);
	}

	async launch(workspacePath?: string): Promise<IDshLaunchResult> {
		return dshLink.launch(workspacePath);
	}

	async pollCapability(timeoutMs?: number): Promise<IDshIdeCapabilityJob | null> {
		return dshLink.pollCapability(timeoutMs);
	}

	async reportCapabilityResult(result: IDshIdeCapabilityResult): Promise<void> {
		return dshLink.reportCapabilityResult(result);
	}

	async notifyIde(event: IDshIdeNotifyEvent): Promise<void> {
		return dshLink.notifyIde(event);
	}
}
