/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { isDshRemoteMuxUrl } from '../../../../platform/dsh/common/dshConnectionRecovery.js';
import { DSH_SESSION, type IDshRouteTable } from '../../../../platform/dsh/common/dshProtocol.js';
import { rewriteDshFetchTarget, rewriteDshWebSocketTarget } from './dshTransportRewrite.js';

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
	globalThis.WebSocket = webSocketBridge as unknown as typeof WebSocket;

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
	routeTimer = window.setTimeout(() => {
		routeTimer = undefined;
		void refreshRoutes();
	}, 2500);

	return () => {
		if (routeTimer !== undefined) {
			window.clearTimeout(routeTimer);
			routeTimer = undefined;
		}
		if (globalThis.fetch === bridge) {
			globalThis.fetch = original;
		}
		if (globalThis.WebSocket === webSocketBridge) {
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
