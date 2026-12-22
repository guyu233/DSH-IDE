/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { DSH_REMOTE_STREAM_MUX_PATH } from '../../../../platform/dsh/common/dshConnectionRecovery.js';
import type { IDshRouteTable } from '../../../../platform/dsh/common/dshProtocol.js';
export function rewriteDshFetchTarget(input: RequestInfo | URL, dshOrigin: string, routes?: IDshRouteTable): string | undefined {
	let raw: string | undefined;
	if (typeof input === 'string') {
		raw = input;
	} else if (input instanceof URL) {
		raw = input.href;
	} else if (input instanceof Request) {
		raw = input.url;
	}
	if (raw === undefined) {
		return undefined;
	}
	// Absolute loopback URLs from third-party plugins bypass the workbench
	// origin and hit CORS. Keep the path but re-anchor it to the one DSH origin
	// that owns the credential and route table.
	if (/^https?:/i.test(raw)) {
		try {
			const absolute = new URL(raw);
			if ((absolute.hostname === '127.0.0.1' || absolute.hostname === 'localhost' || absolute.hostname === '[::1]')
				&& isDshRequestPath(absolute.pathname, routes)) {
				return new URL(`${absolute.pathname}${absolute.search}${absolute.hash}`, dshOrigin).href;
			}
		} catch {
			// fall through to the existing relative/vscode-file handling
		}
		return undefined;
	}
	if (isDshRequestPath(raw, routes)) {
		return new URL(raw, dshOrigin).href;
	}
	// A DSH plugin often builds its URL with `new URL(relative, document.baseURI)`
	// and passes only the pathname to fetch. In the workbench document that path is
	// `/d:/...workbench/dsh-market/...`, not `/dsh-market/...`; the browser then
	// resolves it to `vscode-file://…`. Normalize that workbench path first.
	if (!/^(?:https?:|data:|blob:)/i.test(raw)) {
		const workbenchPath = extractWorkbenchPath(raw);
		if (workbenchPath !== undefined && isDshRequestPath(workbenchPath, routes)) {
			return new URL(workbenchPath, dshOrigin).href;
		}
	}
	let absolute: URL;
	try {
		absolute = new URL(raw, dshOrigin);
	} catch {
		return undefined;
	}
	if (absolute.protocol !== 'vscode-file:') {
		return undefined;
	}
	const path = absolute.pathname;
	// Only paths that actually belong to the workbench document are DSH Host
	// routes. A plain local file (e.g. the in-tree `dsh/client/lib-manifest.json`
	// read by the native shell) is served by Electron's vscode-file handler; with
	// a Host route table that has `fallback: true`, forwarding the absolute
	// filesystem pathname to the Host turned it into a 404 and aborted the boot.
	const requestPath = extractWorkbenchPath(path);
	if (requestPath === undefined) {
		return undefined;
	}
	if (!isDshRequestPath(requestPath, routes)) {
		return undefined;
	}
	return new URL(`${requestPath}${absolute.search}${absolute.hash}`, dshOrigin).href;
}

/**
 * Host experimental-inspector Client ingest (`ws://127.0.0.1:<port>/ingest`).
 *
 * Under the IDE workbench Origin (`vscode-file://vscode-app`) the Host worker
 * rejects the upgrade with 403 (`authorizedClient` Origin / token gate). The
 * Client then reconnect-spams DevTools. Detect those URLs so the shell bridge
 * can stub them instead of dialing.
 */
export function isDshInspectorIngestWebSocket(input: string | URL): boolean {
	const raw = typeof input === 'string' ? input : input.href;
	if (raw === '' || !/^(?:ws|wss):/i.test(raw)) {
		return false;
	}
	try {
		const parsed = new URL(raw);
		if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
			return false;
		}
		if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost' && parsed.hostname !== '[::1]' && parsed.hostname !== '::1') {
			return false;
		}
		return parsed.pathname === '/ingest';
	} catch {
		return false;
	}
}

/**
 * WebSocket/EventSource URLs are not covered by the fetch rewrite. Plugins often
 * pass a relative path or a `vscode-file://` URL; both must be resolved against
 * the one DSH origin so the origin can attach the ticket and Origin can
 * forward the upgrade to the Host's real upgrade table.
 */
export function rewriteDshWebSocketTarget(input: string | URL, dshOrigin: string, routes?: IDshRouteTable): string | undefined {
	const raw = typeof input === 'string' ? input : input.href;
	if (raw === '' || /^(?:data:|blob:)/i.test(raw)) {
		return undefined;
	}
	const origin = new URL(dshOrigin);
	const originWs = `ws://${origin.host}`;
	let parsed: URL;
	try {
		parsed = new URL(raw, dshOrigin);
	} catch {
		return undefined;
	}
	if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
		if (parsed.host === origin.host) {
			return undefined;
		}
		if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost' && parsed.hostname !== '[::1]') {
			return undefined;
		}
		if (!isDshWebSocketPath(parsed.pathname, routes)) {
			return undefined;
		}
		return `${originWs}${parsed.pathname}${parsed.search}${parsed.hash}`;
	}
	let path: string | undefined;
	if (parsed.protocol === 'vscode-file:' || parsed.protocol === 'file:') {
		path = extractWorkbenchPath(parsed.pathname) ?? parsed.pathname;
	} else if (parsed.origin === origin.origin) {
		path = parsed.pathname;
	} else if (raw.startsWith('/') || raw.startsWith('./')) {
		path = parsed.pathname;
	}
	if (path === undefined) {
		const workbenchPath = extractWorkbenchPath(raw);
		if (workbenchPath === undefined) {
			return undefined;
		}
		path = workbenchPath;
	}
	path = normalizeRoutePath(path);
	if (!isDshWebSocketPath(path, routes)) {
		return undefined;
	}
	return `${originWs}${path}${parsed.search}${parsed.hash}`;
}

function isDshWebSocketPath(path: string, routes?: IDshRouteTable): boolean {
	if (path === DSH_REMOTE_STREAM_MUX_PATH || path.startsWith('/sidebar/ws/')) {
		return true;
	}
	if (routes !== undefined && routes.upgrades.some(route => normalizeRoutePath(route.path) === path)) {
		return true;
	}
	return false;
}

function extractWorkbenchPath(raw: string): string | undefined {
	const htmlAt = raw.indexOf('.html/');
	if (htmlAt >= 0) {
		return raw.slice(htmlAt + '.html'.length);
	}
	const workbenchAt = raw.indexOf('/workbench/');
	if (workbenchAt >= 0) {
		return raw.slice(workbenchAt + '/workbench'.length);
	}
	return undefined;
}

/**
 * Host route table is the truth for named routes. Product data-plane prefixes
 * (`/api`, `/assets`, `/plugins`, `/dsh-ide`) always rewrite even when the
 * published table omits them (Host webServer often lists `/api` but not
 * `/assets`). When `routes.fallback === true`, unknown absolute paths still
 * hop through Origin — omitting that bit was fail-closed into `vscode-file://`
 * and surfaced as renderer `TypeError: Failed to fetch`.
 *
 * Plugins commonly pass `/route?query=…`. Match on the pathname only so query
 * / hash never fail-closed into `vscode-file://` (Electron then refuses the load).
 */
function isDshRequestPath(raw: string, routes?: IDshRouteTable): boolean {
	if (/^(?:data:|blob:|https?:|vscode-file:|file:)/i.test(raw)) {
		return false;
	}
	const path = pathnameOnly(raw);
	if (isProductDataPlanePath(path)) {
		return true;
	}
	if (routes === undefined) {
		return false;
	}
	if (routes.exact.some(route => normalizeRoutePath(route.path) === path)) {
		return true;
	}
	if (routes.prefixes.some(route => {
		const prefix = normalizeRoutePath(route.path);
		return path === prefix || path.startsWith(`${prefix}/`);
	})) {
		return true;
	}
	// Host published fallback: every other absolute path is Origin-forwarded.
	return routes.fallback === true && path.startsWith('/');
}

/** Always-on data / control prefixes (Scheme D); never wait on route refresh. */
function isProductDataPlanePath(path: string): boolean {
	return path === '/api' || path.startsWith('/api/')
		|| path === '/assets' || path.startsWith('/assets/')
		|| path === '/plugins' || path.startsWith('/plugins/')
		|| path === '/dsh-ide' || path.startsWith('/dsh-ide/');
}

/** Normalize a relative or path-only URL to `/pathname` (no query/hash). */
function pathnameOnly(raw: string): string {
	const withoutHash = raw.split('#', 1)[0] ?? raw;
	const withoutQuery = withoutHash.split('?', 1)[0] ?? withoutHash;
	return `/${withoutQuery.replace(/^\.\//, '').replace(/^\//, '')}`;
}

function normalizeRoutePath(path: string): string {
	return path.startsWith('/') ? path : `/${path}`;
}
