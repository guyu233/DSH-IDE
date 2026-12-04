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
} from '../common/dshConnection.js';
import {
	DshHostConnectionState,
	subscribeHostConnectionState,
	tryGetHostConnection,
	tryHostConnectionReconnect,
} from '../common/dshHostConnectionBridge.js';

/** Host slots that imply official chrome (incl. ConnectionIndicator) is mounted. */
const HOST_CHROME_SLOTS = new Set([
	'settings.launcher',
	'conversation.header',
	'conversation.session.header',
]);

const STYLE_ID = 'dsh-connection-indicator-style';
const EXIT_MS = 150;
const RECOVERED_HOLD_MS = 1600;

const L = DSH_CONNECTION_LABELS_ZH;
const RECOVERY = resolveDshConnectionConfig(DSH_CONNECTION_RECOVERY_DEFAULTS);

/**
 * Window-level connection control plane + IDE-owned ConnectionIndicator.
 *
 * Recovery timing is Host `recovery-config` (ported). After Cordis connection
 * exists, reconnect / MuxLive follow Host ConnectionHandle — not surface cold boot.
 */
export class DshConnectionService extends Disposable implements IDshConnectionService {

	declare readonly _serviceBrand: undefined;

	private readonly _onDidChangeState = this._register(new Emitter<IDshConnectionState>());
	readonly onDidChangeState = this._onDidChangeState.event;

	private _state: IDshConnectionState = { phase: 'connecting', owner: 'ide' };
	get state(): IDshConnectionState { return this._state; }

	private host: HTMLElement | undefined;
	private layer: HTMLElement | undefined;
	private indicator: HTMLElement | undefined;
	private surfaceActions: { retry: () => void; open: () => void } | undefined;
	private reconnectTimer: number | undefined;
	private reconnectAttempt = 0;
	private recoveredTimer: number | undefined;
	private leaveTimer: number | undefined;
	private hostChromeLive = false;
	private surfaceBooted = false;
	private muxLive = false;
	private hostStateUnsub: (() => void) | undefined;
	private hostStatePoll: number | undefined;
	private renderedPhase: DshConnectionPhase | undefined = 'connecting';

	constructor() {
		super();
		const onEndpoint = (_event: unknown, ...args: unknown[]) => {
			const payload = args[0] as { reachable?: boolean } | undefined;
			if (payload?.reachable === false) {
				this.hostChromeLive = false;
				this.muxLive = false;
				this.detachHostStateWatch();
				if (this._state.phase === 'live' || this._state.owner === 'host' || this.surfaceBooted) {
					this.notifyDisconnected();
				}
			}
		};
		ipcRenderer.on(DSH_ENDPOINT_CHANNEL, onEndpoint);
		this._register(toDisposable(() => ipcRenderer.removeListener(DSH_ENDPOINT_CHANNEL, onEndpoint)));
		this._register(toDisposable(() => {
			this.clearReconnectTimer();
			this.clearUiTimers();
			this.detachHostStateWatch();
			this.layer?.remove();
			this.layer = undefined;
			this.indicator = undefined;
			this.host = undefined;
		}));
	}

	attachHost(host: HTMLElement): void {
		if (this.host === host) {
			this.ensureLayer();
			this.render();
			return;
		}
		this.host = host;
		this.layer?.remove();
		this.layer = undefined;
		this.indicator = undefined;
		this.ensureLayer();
		this.render();
	}

	bindSurfaceActions(actions: { retry: () => void; open: () => void }): void {
		this.surfaceActions = actions;
	}

	notifyConnecting(message?: string): void {
		this.clearReconnectTimer();
		this.muxLive = false;
		this.setState({
			phase: 'connecting',
			owner: this.resolveOwner('connecting'),
			message: message ?? L.connecting,
			detail: L.restart,
		});
	}

	notifySurfaceBooted(): void {
		this.surfaceBooted = true;
		this.clearReconnectTimer();
		// SurfaceBooted ≠ MuxLive — keep connecting until Host generation ready.
		this.setState({
			phase: 'connecting',
			owner: 'ide',
			message: L.connecting,
			detail: L.restart,
		});
		this.attachHostStateWatch();
		// Soft warn at Host generationReadyWarnMs if mux still not up.
		window.setTimeout(() => {
			if (!this.muxLive && this.surfaceBooted && this._state.phase === 'connecting') {
				this.setState({
					phase: 'connecting',
					owner: 'ide',
					message: L.connecting,
					detail: L.restart,
				});
			}
		}, RECOVERY.generationReadyWarnMs);
	}

	notifyHostConnectionState(state: DshHostConnectionState): void {
		if (state === 'connected') {
			this.muxLive = true;
			this.clearReconnectTimer();
			this.reconnectAttempt = 0;
			const owner = this.hostChromeLive ? 'host' : 'ide';
			if (owner === 'host') {
				this.setState({ phase: 'live', owner: 'host' });
				return;
			}
			this.setState({
				phase: 'recovered',
				owner: 'ide',
				message: L.connected,
			});
			this.clearUiTimers();
			this.recoveredTimer = window.setTimeout(() => {
				this.recoveredTimer = undefined;
				if (this._state.phase === 'recovered') {
					this.setState({ phase: 'live', owner: this.resolveOwner('live') });
				}
			}, RECOVERED_HOLD_MS);
			return;
		}
		if (state === 'connecting') {
			this.muxLive = false;
			this.notifyConnecting();
			return;
		}
		// disconnected
		this.muxLive = false;
		if (this.hostChromeLive && tryGetHostConnection()) {
			// Host ConnectionIndicator owns UX — stay silent / yield.
			this.setState({ phase: 'live', owner: 'host' });
			return;
		}
		this.notifyDisconnected();
	}

	notifyDisconnected(message?: string): void {
		this.muxLive = false;
		this.setState({
			phase: 'disconnected',
			owner: 'ide',
			message: message ?? L.error,
			detail: L.reconnect,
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
			this.setState({ phase: 'live', owner: 'host' });
			this.attachHostStateWatch();
			return;
		}
		if (!next && this._state.owner === 'host') {
			this.setState({
				phase: 'disconnected',
				owner: 'ide',
				message: L.error,
				detail: L.reconnect,
			});
			this.scheduleReconnect();
		} else {
			this.render();
		}
	}

	reconnect(): void {
		if (this._store.isDisposed) {
			return;
		}
		this.clearReconnectTimer();

		// Prefer Host ConnectionHandle.reconnect (same as settings-general).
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
		// Pre-shell / door-down only: cold open. Never cold-boot when waiting on mux.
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
		// Cordis connection appears after Gateway loader.await — poll briefly.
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
		// Host ConnectionController: attempt++, delay = 50–100% of backoffCap.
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
		if (this.leaveTimer !== undefined) {
			window.clearTimeout(this.leaveTimer);
			this.leaveTimer = undefined;
		}
	}

	private setState(state: IDshConnectionState): void {
		if (this._store.isDisposed) {
			return;
		}
		this._state = state;
		this._onDidChangeState.fire(state);
		this.render();
	}

	private ensureLayer(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		ensureStyle(host.ownerDocument);
		if (this.layer && this.layer.isConnected) {
			return;
		}
		const layer = host.ownerDocument.createElement('div');
		layer.className = 'dsh-connection-layer';
		layer.dataset.dshLayer = 'connection';
		layer.setAttribute('data-dsh-foundation', 'connection');
		host.append(layer);
		this.layer = layer;
	}

	private render(): void {
		this.ensureLayer();
		const layer = this.layer;
		if (!layer) {
			return;
		}

		if (this._state.owner === 'host' || this._state.phase === 'live') {
			this.beginLeave();
			return;
		}

		const phase = this._state.phase;
		this.leaveTimer !== undefined && window.clearTimeout(this.leaveTimer);
		this.leaveTimer = undefined;
		layer.hidden = false;
		layer.classList.remove('is-leaving');

		let indicator = this.indicator;
		if (!indicator) {
			indicator = layer.ownerDocument.createElement(phase === 'recovered' ? 'div' : 'button');
			indicator.className = 'dsh-connection-indicator';
			if (indicator instanceof HTMLButtonElement) {
				indicator.type = 'button';
			}
			indicator.innerHTML = `
				<span class="dsh-connection-indicator__icon" aria-hidden="true"></span>
				<span class="dsh-connection-indicator__label"></span>
			`;
			indicator.addEventListener('click', () => {
				if (this._state.phase === 'recovered') {
					return;
				}
				this.reconnect();
			});
			layer.replaceChildren(indicator);
			this.indicator = indicator;
		} else if ((phase === 'recovered') !== (indicator.tagName === 'DIV')) {
			indicator.remove();
			this.indicator = undefined;
			this.render();
			return;
		}

		indicator.dataset.phase = phase;
		indicator.classList.toggle('is-success', phase === 'recovered');
		indicator.classList.toggle('is-warning', phase === 'disconnected' || phase === 'connecting');
		if (indicator instanceof HTMLButtonElement) {
			indicator.disabled = phase === 'recovered';
		}
		const label = indicator.querySelector('.dsh-connection-indicator__label');
		const icon = indicator.querySelector('.dsh-connection-indicator__icon');
		if (label) {
			if (phase === 'connecting') {
				label.innerHTML = `${escapeText(this._state.message ?? L.connecting)}<span class="dsh-connection-indicator__dots" aria-hidden="true"><span>.</span><span class="dsh-connection-indicator__dot2">.</span><span class="dsh-connection-indicator__dot3">.</span></span>`;
			} else {
				label.textContent = this._state.message
					?? (phase === 'recovered' ? L.connected : L.error);
			}
		}
		if (icon) {
			icon.innerHTML = phase === 'recovered'
				? checkSvg()
				: phase === 'connecting'
					? spinnerSvg()
					: refreshSvg();
		}
		indicator.setAttribute(
			'aria-label',
			this._state.detail
			?? (phase === 'connecting'
				? L.restart
				: phase === 'recovered'
					? L.connected
					: L.reconnect),
		);
		this.renderedPhase = phase;
	}

	private beginLeave(): void {
		const layer = this.layer;
		if (!layer || layer.hidden) {
			this.renderedPhase = undefined;
			return;
		}
		if (this.renderedPhase === undefined) {
			layer.hidden = true;
			return;
		}
		layer.classList.add('is-leaving');
		this.leaveTimer !== undefined && window.clearTimeout(this.leaveTimer);
		this.leaveTimer = window.setTimeout(() => {
			this.leaveTimer = undefined;
			layer.hidden = true;
			layer.classList.remove('is-leaving');
			this.renderedPhase = undefined;
		}, EXIT_MS);
	}
}

function escapeText(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function refreshSvg(): string {
	return `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 1.5a.75.75 0 0 1 .75.75v1.268a4.75 4.75 0 1 1-1.5 0V2.25A.75.75 0 0 1 8 1.5zm0 3a3.25 3.25 0 1 0 3.25 3.25H9.8a.75.75 0 0 1 0-1.5h2.2A.75.75 0 0 1 12.75 7 4.75 4.75 0 1 1 8 2.25z"/></svg>`;
}

function checkSvg(): string {
	return `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.5 11.2 3.3 8l1.05-1.05L6.5 9.1l5.15-5.15L12.7 5 6.5 11.2z"/></svg>`;
}

function spinnerSvg(): string {
	return `<svg class="dsh-connection-indicator__spinner" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="3"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="40 60"/></svg>`;
}

function ensureStyle(doc: Document): void {
	if (doc.getElementById(STYLE_ID)) {
		return;
	}
	const style = doc.createElement('style');
	style.id = STYLE_ID;
	style.textContent = `
.dsh-connection-layer {
	position: absolute;
	top: 8px;
	right: 12px;
	z-index: 30;
	pointer-events: none;
	transition: opacity ${EXIT_MS}ms ease-out;
}
.dsh-connection-layer.is-leaving { opacity: 0; }
.dsh-connection-indicator {
	pointer-events: auto;
	appearance: none;
	flex: none;
	display: inline-grid;
	grid-template-columns: 14px max-content;
	align-items: center;
	column-gap: 4px;
	height: 28px;
	padding: 0 8px;
	box-sizing: border-box;
	border: 1px solid transparent;
	border-radius: 6px;
	font: 500 12px/18px var(--vscode-font-family, sans-serif);
	white-space: nowrap;
	cursor: pointer;
	animation: dsh-connection-enter ${EXIT_MS}ms ease-out;
}
.dsh-connection-indicator.is-warning {
	background: color-mix(in srgb, var(--vscode-inputValidation-warningBackground, #fff3cd) 70%, transparent);
	color: var(--vscode-inputValidation-warningForeground, #9a6700);
	border-color: color-mix(in srgb, var(--vscode-inputValidation-warningBorder, #9a6700) 20%, transparent);
}
.dsh-connection-indicator.is-success {
	background: color-mix(in srgb, var(--vscode-testing-iconPassed, #388a34) 18%, transparent);
	color: var(--vscode-testing-iconPassed, #388a34);
	border-color: color-mix(in srgb, var(--vscode-testing-iconPassed, #388a34) 20%, transparent);
	cursor: default;
}
.dsh-connection-indicator.is-warning:hover:not(:disabled) {
	filter: brightness(1.04);
}
.dsh-connection-indicator:focus-visible {
	outline: 2px solid var(--vscode-focusBorder, #0078d4);
	outline-offset: 2px;
}
.dsh-connection-indicator__icon {
	display: grid; place-items: center; width: 14px; height: 14px;
}
.dsh-connection-indicator__label { text-align: left; }
.dsh-connection-indicator__dots {
	display: inline-block; width: 1em; text-align: left;
}
.dsh-connection-indicator__dot2 { animation: dsh-dot2 1.5s step-end infinite; }
.dsh-connection-indicator__dot3 { animation: dsh-dot3 1.5s step-end infinite; }
.dsh-connection-indicator__spinner { animation: dsh-spin 0.9s linear infinite; }
@keyframes dsh-connection-enter { from { opacity: 0; } }
@keyframes dsh-dot2 { 0%, 33.32% { opacity: 0; } 33.33%, 100% { opacity: 1; } }
@keyframes dsh-dot3 { 0%, 66.65% { opacity: 0; } 66.66%, 100% { opacity: 1; } }
@keyframes dsh-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
	.dsh-connection-indicator,
	.dsh-connection-indicator__dot2,
	.dsh-connection-indicator__dot3,
	.dsh-connection-indicator__spinner { animation: none; }
}
`;
	doc.head.append(style);
}
