/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

import { DSH_SESSION } from '../common/dshProtocol.js';
import { dshLink } from './dshLink.js';

/**
 * W2 进程归属通道 — IDE main → host plugin fiber 进程登记表.
 *
 * The host plugin fiber owns the one process registry (D1). IDE-side child
 * processes (UtilityProcess children, DAP adapters, …) are spawned inside the
 * Electron main process, where `ctx.subprocess` does not exist. So the main
 * process reports each spawn/exit over the existing authenticated EditorPeer
 * control surface: `POST /dsh-ide/ide/process` (same loopback + editor
 * credential as every other /dsh-ide control call).
 *
 * Fire-and-forget: a report must never break a spawn. The host dedupes by
 * (kind, pid) and notes exit by pid.
 */

let seq = 0;

function post(body: Record<string, unknown>): void {
	try {
		void dshLink.fetchPeer(DSH_SESSION.process, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
		}, 5_000).catch(() => { /* host unreachable: registry report is best effort */ });
	} catch {
		/* never break a spawn path */
	}
}

/** Report one child process into the host fiber registry. */
export function reportDshProcessSpawn(kind: string, pid: number | undefined, label?: string): void {
	if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) {
		return;
	}
	post({ op: 'register', kind, pid, label: label ?? '', parentPid: process.pid, seq: ++seq });
}

/** Report a child process exit so the host registry marks the row exited. */
export function reportDshProcessExit(pid: number | undefined): void {
	if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) {
		return;
	}
	post({ op: 'exit', pid });
}
