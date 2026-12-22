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
 * - `ide` — workbench status-bar pill (Desktop ConnectionIndicator copy).
 * - `host` — Cordis/settings-general chrome is mounted; IDE still announces outages in the status bar.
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

/**
 * Control-plane ladder (docs/DSH-IDE-控制面契约.md).
 * Probes / status tooltips use this to show which rung failed.
 */
export type DshConnectionRung =
	| 'hostDown'
	| 'peerLive'
	| 'originUp'
	| 'surfaceBooted'
	| 'muxLive';

export interface IDshConnectionState {
	readonly phase: DshConnectionPhase;
	readonly owner: DshConnectionOwner;
	/** Localized primary label when phase is not `live`. */
	readonly message?: string;
	/** Localized aria / action hint. */
	readonly detail?: string;
	/** Highest ladder rung reached; undefined until first notify. */
	readonly rung?: DshConnectionRung;
}

/**
 * Window-level DSH connection control plane.
 *
 * Control-plane path: HostDown → PeerLive → OriginUp → SurfaceBooted → MuxLive.
 * Recovery timing comes from Host `dshConnectionRecovery` (ported recovery-config).
 * After Cordis mounts, reconnect / wait / validate belong to Host ConnectionHandle.
 *
 * Soft peer/mux drop: Ready surface + status-bar pill; ViewPane skeletons stay
 * until compose portals or surface Error (no Ready+empty-canvas forever).
 */
export interface IDshConnectionService {
	readonly _serviceBrand: undefined;

	readonly state: IDshConnectionState;
	readonly onDidChangeState: Event<IDshConnectionState>;

	attachHost(host: HTMLElement): void;

	/** Surface / peer boot in progress (not yet MuxLive). */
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

	/** Peer / Origin / shell asset boot failed — IDE owns reconnect chrome. */
	notifyDisconnected(message?: string): void;

	notifyBlocks(blocks: readonly string[]): void;

	/**
	 * Immediate reconnect: Host `connection.reconnect()` when Cordis is live;
	 * otherwise surface open/retry only for pre-shell peer failures.
	 */
	reconnect(): void;

	bindSurfaceActions(actions: { retry: () => void; open: () => void }): void;
}
