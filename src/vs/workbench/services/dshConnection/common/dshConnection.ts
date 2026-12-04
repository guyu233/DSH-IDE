/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../base/common/event.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';
import type { DshHostConnectionState } from './dshHostConnectionBridge.js';

export const IDshConnectionService = createDecorator<IDshConnectionService>('dshConnectionService');

/**
 * Who currently owns connection chrome.
 *
 * - `ide` — Host shell / Cordis ConnectionIndicator is not live; foundation indicator paints.
 * - `host` — Official settings-general ConnectionIndicator (or equivalent) owns UX.
 */
export type DshConnectionOwner = 'ide' | 'host';

/**
 * Visual / recovery phase aligned with Host `ConnectionIndicatorState`,
 * plus `live` when there is nothing to show.
 */
export type DshConnectionPhase =
	| 'live'
	| 'disconnected'
	| 'connecting'
	| 'recovered';

export interface IDshConnectionState {
	readonly phase: DshConnectionPhase;
	readonly owner: DshConnectionOwner;
	/** Localized primary label when phase is not `live`. */
	readonly message?: string;
	/** Localized aria / action hint. */
	readonly detail?: string;
}

/**
 * Window-level DSH connection control plane.
 *
 * Control-plane path: HostDown → DoorUp → OriginUp → SurfaceBooted → MuxLive.
 * Recovery timing comes from Host `dshConnectionRecovery` (ported recovery-config).
 * After Cordis mounts, reconnect / wait / validate belong to Host ConnectionHandle.
 *
 * Disconnect only affects data / indicator ownership — CanvasHost skeletons stay
 * mounted; surface chrome is not torn down for a door/mux drop.
 */
export interface IDshConnectionService {
	readonly _serviceBrand: undefined;

	readonly state: IDshConnectionState;
	readonly onDidChangeState: Event<IDshConnectionState>;

	attachHost(host: HTMLElement): void;

	/** Surface / door boot in progress (not yet MuxLive). */
	notifyConnecting(message?: string): void;

	/**
	 * Official shell scripts mounted (SurfaceBooted). Still waiting for Host
	 * generation ready / mux — do **not** treat as live.
	 */
	notifySurfaceBooted(): void;

	/**
	 * Host ConnectionState from Cordis (`connected` | `connecting` | `disconnected`)
	 * or a physical mux open/close probe when the handle is not yet discoverable.
	 */
	notifyHostConnectionState(state: DshHostConnectionState): void;

	/** Door / Origin / shell asset boot failed — IDE owns reconnect chrome. */
	notifyDisconnected(message?: string): void;

	notifyBlocks(blocks: readonly string[]): void;

	/**
	 * Immediate reconnect: Host `connection.reconnect()` when Cordis is live;
	 * otherwise surface open/retry only for pre-shell door failures.
	 */
	reconnect(): void;

	bindSurfaceActions(actions: { retry: () => void; open: () => void }): void;
}
