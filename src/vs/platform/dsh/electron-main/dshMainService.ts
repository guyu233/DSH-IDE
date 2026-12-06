/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ILogService } from '../../log/common/log.js';
import { IDshIdeCapabilityJob, IDshIdeCapabilityResult, IDshLaunchResult, IDshMainService, IDshStatus } from '../common/dshProtocol.js';
import { dshLink } from './dshLink.js';

/**
 * Chrome-side EditorPeer client (status / raw request / launch / capability inbox).
 * Session CRUD stays inside the official DSH client — not duplicated here.
 */
export class DshMainService implements IDshMainService {

	declare readonly _serviceBrand: undefined;

	constructor(
		@ILogService private readonly logService: ILogService,
	) { }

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
}
