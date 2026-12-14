/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { isDshRemoteMuxUrl } from '../../../../platform/dsh/common/dshConnectionRecovery.js';
import { DSH_SESSION, type IDshRouteTable } from '../../../../platform/dsh/common/dshProtocol.js';
import { isDshInspectorIngestWebSocket, rewriteDshFetchTarget, rewriteDshWebSocketTarget } from './dshTransportRewrite.js';
import { mainWindow } from '../../../../base/browser/window.js';

export interface IDshShellFetchBridgeOptions {
	readonly baseUrl: string;
	readonly initialRoutes?: IDshRouteTable;
	readonly tryLocalUrl: (reference: string) => string | undefined;
	readonly onMuxState?: (state: 'connected' | 'disconnected' | 'connecting') => void;
}

/**
 * Install Origin-aware fetch / WebSocket / EventSource / XHR bridges for the
 * native shell document. Returns a disposer that restores globals.
 */
export function installDshShellFetchBridge(options: IDshShellFetchBridgeOptions): () => void {
	const { baseUrl, tryLocalUrl, onMuxState } = options;
	const original = globalThis.fetch;
	const OriginalWebSocket = globalThis.WebSocket;
	const OriginalEventSource = globalThis.EventSource;
	let routes = options.initialRoutes;
	let routeTimer: number | undefined;

	const bridge: typeof fetch = (input, init) => {
		const raw = typeof input === 'string'
			? input
			: input instanceof URL
				? input.href
				: input instanceof Request
					? input.url
					: undefined;
		if (raw !== undefined) {
			const local = tryLocalUrl(raw);
			if (local !== undefined) {
				if (input instanceof Request) {
					return original.call(globalThis, new Request(local, input), init);
				}
				return original.call(globalThis, local, init);
			}
		}
		const rewritten = rewriteDshFetchTarget(input, baseUrl, routes);
		if (typeof rewritten === 'string' && input instanceof Request) {
			return original.call(globalThis, new Request(rewritten, input), init);
		}
		if (typeof rewritten === 'string') {
			return original.call(globalThis, rewritten, init);
		}
		return original.call(globalThis, input, init);
	};
	globalThis.fetch = bridge;

	const webSocketBridge = class extends OriginalWebSocket {
		constructor(url: string | URL, protocols?: string | string[]) {
			const rewritten = rewriteDshWebSocketTarget(url, baseUrl, routes);
			const finalUrl = rewritten ?? url;
			super(finalUrl, protocols);
			const href = typeof finalUrl === 'string' ? finalUrl : finalUrl.href;
			if (onMuxState && isDshRemoteMuxUrl(href)) {
				onMuxState('connecting');
				this.addEventListener('open', () => onMuxState('connected'));
				this.addEventListener('close', () => onMuxState('disconnected'));
				this.addEventListener('error', () => onMuxState('disconnected'));
			}
		}
	};
	// Factory so inspector /ingest can return a non-connecting stub (derived
	// constructors cannot `return` before `super`, and a real dial 403-spams).
	const bridgedWebSocket = function (this: unknown, url: string | URL, protocols?: string | string[]): WebSocket {
		if (isDshInspectorIngestWebSocket(url)) {
			return createDshInspectorIngestStub(url, protocols);
		}
		return new webSocketBridge(url, protocols);
	} as unknown as typeof WebSocket;
	bridgedWebSocket.prototype = OriginalWebSocket.prototype;
	(bridgedWebSocket as unknown as Record<string, unknown>).CONNECTING = OriginalWebSocket.CONNECTING;
	(bridgedWebSocket as unknown as Record<string, unknown>).OPEN = OriginalWebSocket.OPEN;
	(bridgedWebSocket as unknown as Record<string, unknown>).CLOSING = OriginalWebSocket.CLOSING;
	(bridgedWebSocket as unknown as Record<string, unknown>).CLOSED = OriginalWebSocket.CLOSED;
	globalThis.WebSocket = bridgedWebSocket;

	const eventSourceBridge = OriginalEventSource === undefined
		? undefined
		: class extends OriginalEventSource {
			constructor(url: string | URL, init?: EventSourceInit) {
				const rewritten = rewriteDshFetchTarget(url, baseUrl, routes);
				super(rewritten ?? url, init);
			}
		};
	if (eventSourceBridge !== undefined) {
		globalThis.EventSource = eventSourceBridge as unknown as typeof EventSource;
	}

	const originalXhrOpen = typeof XMLHttpRequest !== 'undefined'
		? XMLHttpRequest.prototype.open as (this: XMLHttpRequest, method: string, url: string, async?: boolean, username?: string | null, password?: string | null) => void
		: undefined;
	const xhrBridge = originalXhrOpen === undefined
		? undefined
		: function (this: XMLHttpRequest, method: string, url: string | URL, async?: boolean, username?: string | null, password?: string | null): void {
			const raw = typeof url === 'string' ? url : url.href;
			const rewritten = rewriteDshFetchTarget(raw, baseUrl, routes);
			originalXhrOpen.call(this, method, rewritten ?? raw, async, username, password);
		} as typeof XMLHttpRequest.prototype.open;
	if (xhrBridge !== undefined) {
		XMLHttpRequest.prototype.open = xhrBridge;
	}

	const refreshRoutes = async (): Promise<void> => {
		try {
			const response = await original.call(globalThis, new URL(DSH_SESSION.routes, baseUrl).href);
			if (!response.ok) {
				return;
			}
			const value = await response.json() as Partial<IDshRouteTable>;
			if (Array.isArray(value.exact) && Array.isArray(value.prefixes) && Array.isArray(value.upgrades)) {
				routes = {
					exact: value.exact,
					prefixes: value.prefixes,
					upgrades: value.upgrades,
					fallback: value.fallback === true,
				};
			}
		} catch {
			// A route refresh is best-effort; the boot snapshot still works.
		}
	};
	void refreshRoutes();
	routeTimer = mainWindow.setTimeout(() => {
		routeTimer = undefined;
		void refreshRoutes();
	}, 2500);

	return () => {
		if (routeTimer !== undefined) {
			mainWindow.clearTimeout(routeTimer);
			routeTimer = undefined;
		}
		if (globalThis.fetch === bridge) {
			globalThis.fetch = original;
		}
		if (globalThis.WebSocket === bridgedWebSocket) {
			globalThis.WebSocket = OriginalWebSocket;
		}
		if (eventSourceBridge !== undefined && globalThis.EventSource === eventSourceBridge) {
			globalThis.EventSource = OriginalEventSource;
		}
		if (xhrBridge !== undefined && XMLHttpRequest.prototype.open === xhrBridge) {
			XMLHttpRequest.prototype.open = originalXhrOpen!;
		}
	};
}

/**
 * Silent sink for Host inspector Client ingest under the IDE shell.
 *
 * Fakes an OPEN socket so experimental-inspector does not reconnect-spam after
 * the real Host upgrade returns 403 for `vscode-file://` Origins. Sends are
 * dropped; product data-plane WebSockets are unaffected.
 */
export function createDshInspectorIngestStub(url: string | URL, protocols?: string | string[]): WebSocket {
	const href = typeof url === 'string' ? url : url.href;
	const protocol = typeof protocols === 'string'
		? protocols
		: Array.isArray(protocols)
			? (protocols[0] ?? '')
			: '';
	const target = new EventTarget();
	const stub: {
		readyState: number;
		bufferedAmount: number;
		extensions: string;
		protocol: string;
		url: string;
		binaryType: BinaryType;
		onopen: ((this: WebSocket, ev: Event) => unknown) | null;
		onerror: ((this: WebSocket, ev: Event) => unknown) | null;
		onclose: ((this: WebSocket, ev: CloseEvent) => unknown) | null;
		onmessage: ((this: WebSocket, ev: MessageEvent) => unknown) | null;
		addEventListener: EventTarget['addEventListener'];
		removeEventListener: EventTarget['removeEventListener'];
		dispatchEvent: EventTarget['dispatchEvent'];
		send: (data: string | ArrayBufferLike | Blob | ArrayBufferView) => void;
		close: (code?: number, reason?: string) => void;
		CONNECTING: number;
		OPEN: number;
		CLOSING: number;
		CLOSED: number;
	} = {
		CONNECTING: 0,
		OPEN: 1,
		CLOSING: 2,
		CLOSED: 3,
		readyState: 0,
		bufferedAmount: 0,
		extensions: '',
		protocol,
		url: href,
		binaryType: 'blob',
		onopen: null,
		onerror: null,
		onclose: null,
		onmessage: null,
		addEventListener: target.addEventListener.bind(target),
		removeEventListener: target.removeEventListener.bind(target),
		dispatchEvent: target.dispatchEvent.bind(target),
		send() {
			// Drop inspector frames — Host will not accept this Origin.
		},
		close(code?: number, reason?: string) {
			if (stub.readyState === stub.CLOSED) {
				return;
			}
			stub.readyState = stub.CLOSED;
			const event = new CloseEvent('close', {
				code: code ?? 1000,
				reason: reason ?? 'dsh-ide blocked inspector ingest',
				wasClean: true,
			});
			stub.onclose?.call(stub as unknown as WebSocket, event);
			target.dispatchEvent(event);
		},
	};
	queueMicrotask(() => {
		if (stub.readyState !== stub.CONNECTING) {
			return;
		}
		stub.readyState = stub.OPEN;
		const event = new Event('open');
		stub.onopen?.call(stub as unknown as WebSocket, event);
		target.dispatchEvent(event);
	});
	return stub as unknown as WebSocket;
}
