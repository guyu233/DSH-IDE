/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Emitter } from '../../../../base/common/event.js';
import { Disposable, toDisposable } from '../../../../base/common/lifecycle.js';
import { ipcRenderer } from '../../../../base/parts/sandbox/electron-browser/globals.js';
import {
	DSH_CONNECTION_LABELS_ZH,
	DSH_CONNECTION_RECOVERY_DEFAULTS,
	dshConnectionBackoffDelay,
	resolveDshConnectionConfig,
} from '../../../../platform/dsh/common/dshConnectionRecovery.js';
import { DSH_ENDPOINT_CHANNEL } from '../../../../platform/dsh/common/dshProtocol.js';
import {
	IDshConnectionService,
	IDshConnectionState,
	DshConnectionOwner,
	DshConnectionPhase,
	DshConnectionRung,
} from '../common/dshConnection.js';
import {
	DshHostConnectionState,
	subscribeHostConnectionState,
	tryGetHostConnection,
	tryHostConnectionReconnect,
} from '../common/dshHostConnectionBridge.js';

/** Host slots that imply official chrome is mounted (Desktop Settings-side pill). */
const HOST_CHROME_SLOTS = new Set([
	'settings.launcher',
	'conversation.header',
	'conversation.session.header',
]);

/** Match Desktop ConnectionIndicator recovered hold (~2s). */
const RECOVERED_HOLD_MS = 2000;

const L = DSH_CONNECTION_LABELS_ZH;
const RECOVERY = resolveDshConnectionConfig(DSH_CONNECTION_RECOVERY_DEFAULTS);

/**
 * Window-level connection control plane.
 *
 * Product chrome lives in the workbench status bar (`dshStatusBar.contribution`),
 * not a floating DOM pill on the surface host. First boot stays silent until an
 * outage; reconnect follows Host ConnectionHandle when Cordis is up.
 */
export class DshConnectionService extends Disposable implements IDshConnectionService {

	declare readonly _serviceBrand: undefined;

	private readonly _onDidChangeState = this._register(new Emitter<IDshConnectionState>());
	readonly onDidChangeState = this._onDidChangeState.event;

	/** Silent until the first outage — Desktop “首次启动保持静默”. */
	private _state: IDshConnectionState = { phase: 'live', owner: 'ide', rung: 'hostDown' };
	get state(): IDshConnectionState { return this._state; }

	private surfaceActions: { retry: () => void; open: () => void } | undefined;
	private reconnectTimer: number | undefined;
	private reconnectAttempt = 0;
	private recoveredTimer: number | undefined;
	private hostChromeLive = false;
	private surfaceBooted = false;
	private muxLive = false;
	/** Highest ladder rung reached this session. */
	private rung: DshConnectionRung = 'hostDown';
	/** True after the first disconnect / door failure — recovered flash is allowed. */
	private hadOutage = false;
	private hostStateUnsub: (() => void) | undefined;
	private hostStatePoll: number | undefined;

	constructor() {
		super();
		const onEndpoint = (_event: unknown, ...args: unknown[]) => {
			const payload = args[0] as { reachable?: boolean } | undefined;
			if (payload?.reachable === false) {
				this.hostChromeLive = false;
				this.muxLive = false;
				this.advanceRung('hostDown');
				this.detachHostStateWatch();
				if (this._state.phase === 'live' || this._state.owner === 'host' || this.surfaceBooted) {
					this.notifyDisconnected();
				}
				return;
			}
			if (payload?.reachable === true) {
				this.advanceRung('doorUp');
				this.advanceRung('originUp');
			}
		};
		ipcRenderer.on(DSH_ENDPOINT_CHANNEL, onEndpoint);
		this._register(toDisposable(() => ipcRenderer.removeListener(DSH_ENDPOINT_CHANNEL, onEndpoint)));
		this._register(toDisposable(() => {
			this.clearReconnectTimer();
			this.clearUiTimers();
			this.detachHostStateWatch();
		}));
	}

	attachHost(_host: HTMLElement): void {
		// Status-bar chrome only — no surface-hosted ConnectionIndicator layer.
	}

	bindSurfaceActions(actions: { retry: () => void; open: () => void }): void {
		this.surfaceActions = actions;
	}

	notifyConnecting(message?: string): void {
		this.clearReconnectTimer();
		this.muxLive = false;
		this.advanceRung(this.surfaceBooted ? 'surfaceBooted' : 'originUp');
		this.setState({
			phase: 'connecting',
			owner: this.resolveOwner('connecting'),
			message: message ?? L.connecting,
			detail: this.rungDetail(L.restart),
			rung: this.rung,
		});
	}

	notifySurfaceBooted(): void {
		this.surfaceBooted = true;
		this.advanceRung('surfaceBooted');
		this.clearReconnectTimer();
		// SurfaceBooted ≠ MuxLive — keep connecting until Host generation ready.
		// Status bar stays silent until hadOutage (first-boot silence).
		this.setState({
			phase: 'connecting',
			owner: 'ide',
			message: L.connecting,
			detail: this.rungDetail(L.restart),
			rung: this.rung,
		});
		this.attachHostStateWatch();
		window.setTimeout(() => {
			if (!this.muxLive && this.surfaceBooted && this._state.phase === 'connecting') {
				this.setState({
					phase: 'connecting',
					owner: 'ide',
					message: L.connecting,
					detail: this.rungDetail(L.restart),
					rung: this.rung,
				});
			}
		}, RECOVERY.generationReadyWarnMs);
	}

	notifyHostConnectionState(state: DshHostConnectionState): void {
		if (state === 'connected') {
			this.muxLive = true;
			this.advanceRung('muxLive');
			this.clearReconnectTimer();
			this.reconnectAttempt = 0;
			if (!this.hadOutage) {
				// First successful link: go live without a green flash.
				this.setState({ phase: 'live', owner: this.hostChromeLive ? 'host' : 'ide', rung: this.rung });
				return;
			}
			this.setState({
				phase: 'recovered',
				owner: 'ide',
				message: L.connected,
				rung: this.rung,
			});
			this.clearUiTimers();
			this.recoveredTimer = window.setTimeout(() => {
				this.recoveredTimer = undefined;
				if (this._state.phase === 'recovered') {
					this.setState({ phase: 'live', owner: this.resolveOwner('live'), rung: this.rung });
				}
			}, RECOVERED_HOLD_MS);
			return;
		}
		if (state === 'connecting') {
			this.muxLive = false;
			this.notifyConnecting();
			return;
		}
		// disconnected — IDE status bar owns product chrome (not Desktop Settings pill).
		this.muxLive = false;
		this.notifyDisconnected();
	}

	notifyDisconnected(message?: string): void {
		this.muxLive = false;
		this.hadOutage = true;
		this.setState({
			phase: 'disconnected',
			owner: 'ide',
			message: message ?? L.error,
			detail: this.rungDetail(L.reconnect),
			rung: this.rung,
		});
		this.scheduleReconnect();
	}

	notifyBlocks(blocks: readonly string[]): void {
		const next = blocks.some(name => HOST_CHROME_SLOTS.has(name));
		if (next === this.hostChromeLive) {
			return;
		}
		this.hostChromeLive = next;
		if (next && this.muxLive) {
			this.clearReconnectTimer();
			this.setState({ phase: 'live', owner: 'host', rung: this.rung });
			this.attachHostStateWatch();
			return;
		}
		if (!next && this._state.owner === 'host') {
			this.hadOutage = true;
			this.setState({
				phase: 'disconnected',
				owner: 'ide',
				message: L.error,
				detail: this.rungDetail(L.reconnect),
				rung: this.rung,
			});
			this.scheduleReconnect();
		}
	}

	reconnect(): void {
		if (this._store.isDisposed) {
			return;
		}
		this.clearReconnectTimer();

		if (this.surfaceBooted || this.hostChromeLive || this._state.owner === 'host') {
			if (tryHostConnectionReconnect()) {
				this.notifyConnecting();
				return;
			}
		}

		this.notifyConnecting(L.connecting);
		const actions = this.surfaceActions;
		if (!actions) {
			return;
		}
		if (!this.surfaceBooted) {
			actions.open();
			return;
		}
		actions.retry();
	}

	private attachHostStateWatch(): void {
		this.detachHostStateWatch();
		const bind = (): boolean => {
			const unsub = subscribeHostConnectionState(state => {
				if (state) {
					this.notifyHostConnectionState(state);
				}
			});
			if (tryGetHostConnection()) {
				this.hostStateUnsub = unsub;
				return true;
			}
			unsub();
			return false;
		};
		if (bind()) {
			return;
		}
		let tries = 0;
		this.hostStatePoll = window.setInterval(() => {
			tries += 1;
			if (bind() || tries > 40) {
				if (this.hostStatePoll !== undefined) {
					window.clearInterval(this.hostStatePoll);
					this.hostStatePoll = undefined;
				}
			}
		}, 250);
	}

	private detachHostStateWatch(): void {
		this.hostStateUnsub?.();
		this.hostStateUnsub = undefined;
		if (this.hostStatePoll !== undefined) {
			window.clearInterval(this.hostStatePoll);
			this.hostStatePoll = undefined;
		}
	}

	private resolveOwner(phase: DshConnectionPhase): DshConnectionOwner {
		if (this.hostChromeLive && this.muxLive && phase !== 'disconnected') {
			return 'host';
		}
		return 'ide';
	}

	private scheduleReconnect(): void {
		if (this._store.isDisposed || this._state.owner !== 'ide') {
			return;
		}
		this.clearReconnectTimer();
		this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 32);
		const delayMs = Math.floor(dshConnectionBackoffDelay(this.reconnectAttempt, RECOVERY));
		this.reconnectTimer = window.setTimeout(() => {
			this.reconnectTimer = undefined;
			if (this._store.isDisposed || this._state.phase === 'live' || this._state.owner === 'host' || this.muxLive) {
				return;
			}
			this.reconnect();
		}, delayMs);
	}

	private clearReconnectTimer(): void {
		if (this.reconnectTimer !== undefined) {
			window.clearTimeout(this.reconnectTimer);
			this.reconnectTimer = undefined;
		}
	}

	private clearUiTimers(): void {
		if (this.recoveredTimer !== undefined) {
			window.clearTimeout(this.recoveredTimer);
			this.recoveredTimer = undefined;
		}
	}

	private setState(state: IDshConnectionState): void {
		if (this._store.isDisposed) {
			return;
		}
		this._state = { ...state, rung: state.rung ?? this.rung };
		this._onDidChangeState.fire(this._state);
	}

	private static readonly RUNG_ORDER: readonly DshConnectionRung[] = [
		'hostDown', 'doorUp', 'originUp', 'surfaceBooted', 'muxLive',
	];

	private advanceRung(next: DshConnectionRung): void {
		const order = DshConnectionService.RUNG_ORDER;
		const cur = order.indexOf(this.rung);
		const nxt = order.indexOf(next);
		if (next === 'hostDown') {
			this.rung = 'hostDown';
			return;
		}
		if (nxt >= cur) {
			this.rung = next;
		}
	}

	private rungDetail(fallback: string): string {
		return `${fallback} · ${this.rung}`;
	}
}
