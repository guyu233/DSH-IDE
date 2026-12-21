/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { DSH_SESSION, DSH_SESSION_ROOT, dshEditorAuthorization, type IDshBootPayload, type IDshRouteTable } from '../common/dshProtocol.js';
import { DSH_REMOTE_STREAM_MUX_PATH } from '../common/dshConnectionRecovery.js';
import { extractDshBootManifest, extractDshShellBoot, filterDshBootHtml } from './dshBootHtml.js';
import { dshLink } from './dshLink.js';

/**
 * The local origin the renderer sees (Scheme D).
 *
 * Not a second backend: every request is forwarded to the Host with the
 * editor credential. Control methods stay under `/dsh-ide/*`; page traffic
 * hits Host-native paths directly (no `/dsh-ide/web` loopback).
 */
export class DshOrigin {

	private server: Server | undefined;
	private starting: Promise<string> | undefined;
	private port = 0;

	async boot(): Promise<IDshBootPayload> {
		const baseUrl = await this.ensureServer();
		const response = await dshLink.fetchPeer(DSH_SESSION.render, { method: 'GET' });
		if (!response.ok) {
			throw new Error(`dsh origin: render failed (${response.status})`);
		}
		const html = filterDshBootHtml(await response.text());
		const endpoint = dshLink.endpoint();
		const manifest = extractDshBootManifest(html);
		const shell = extractDshShellBoot(html, baseUrl, manifest);
		const routes = await this.readRouteTable();
		return {
			baseUrl,
			apiBase: '/api',
			wsPath: endpoint?.wsPath ?? DSH_REMOTE_STREAM_MUX_PATH,
			...(shell === undefined ? {} : { shell: { ...shell, ...(routes === undefined ? {} : { routes }) } }),
		};
	}

	private async readRouteTable(): Promise<IDshRouteTable | undefined> {
		try {
			const response = await dshLink.fetchPeer(DSH_SESSION.routes, { method: 'GET' });
			if (!response.ok) {
				return undefined;
			}
			const table = await response.json() as Partial<IDshRouteTable>;
			if (!Array.isArray(table.exact) || !Array.isArray(table.prefixes) || !Array.isArray(table.upgrades)) {
				return undefined;
			}
			return {
				exact: table.exact,
				prefixes: table.prefixes,
				upgrades: table.upgrades,
				fallback: table.fallback === true,
			};
		} catch {
			return undefined;
		}
	}

	dispose(): void {
		this.server?.close();
		this.server = undefined;
		this.starting = undefined;
		this.port = 0;
	}

	/** Reject browser-like Origins that are not the workbench or this loopback. */
	private acceptsOrigin(req: IncomingMessage): boolean {
		return this.corsAllowOrigin(req) !== undefined || req.headers.origin === undefined || req.headers.origin === 'null';
	}

	/**
	 * Echo an allowed request Origin for CORS.
	 *
	 * The workbench document is `vscode-file://…` while shell assets load from
	 * this loopback as classic/module scripts — that is cross-origin. Returning
	 * our own `http://127.0.0.1:<port>` as ACAO fails the browser CORS check and
	 * surfaces as `dsh native shell: failed to load …/assets/index-*.js`.
	 */
	private corsAllowOrigin(req: IncomingMessage): string | undefined {
		const origin = req.headers.origin;
		if (origin === undefined || origin === 'null') {
			return undefined;
		}
		if (typeof origin !== 'string') {
			return undefined;
		}
		if (origin.startsWith('vscode-file://') || origin.startsWith('vscode-webview://')) {
			return origin;
		}
		if (origin === `http://127.0.0.1:${this.port}` || origin === `http://localhost:${this.port}`) {
			return origin;
		}
		return undefined;
	}

	/**
	 * CORS headers for workbench 鈫?Origin hops.
	 */
	private corsResponseHeaders(req: IncomingMessage): Record<string, string> {
		const allowOrigin = this.corsAllowOrigin(req) ?? this.baseUrl;
		const requested = req.headers['access-control-request-headers'];
		const allowHeaders = typeof requested === 'string' && requested.trim().length > 0
			? requested
			: 'content-type, authorization, x-requested-with';
		return {
			'access-control-allow-origin': allowOrigin,
			'access-control-allow-credentials': 'true',
			'access-control-allow-headers': allowHeaders,
			'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
			'vary': 'Origin, Access-Control-Request-Headers',
		};
	}

	/**
	 * One local server per main process. Boot calls may overlap (panel reopen
	 * while the first boot is still running), so the promise is shared.
	 */
	private ensureServer(): Promise<string> {
		if (this.server !== undefined) {
			return Promise.resolve(this.baseUrl);
		}
		if (this.starting !== undefined) {
			return this.starting;
		}
		const starting = this.startServer().finally(() => {
			this.starting = undefined;
		});
		this.starting = starting;
		return starting;
	}

	private async startServer(): Promise<string> {
		const server = createServer((req, res) => { void this.handle(req, res); });
		server.on('upgrade', (req, socket, head) => this.proxyUpgrade(req, socket, head));
		await new Promise<void>((resolve, reject) => {
			server.once('error', reject);
			server.listen(0, '127.0.0.1', () => {
				server.removeListener('error', reject);
				const address = server.address();
				if (address === null || typeof address === 'string') {
					reject(new Error('dsh origin: no local address'));
					return;
				}
				this.port = address.port;
				resolve();
			});
		});
		this.server = server;
		return this.baseUrl;
	}

	private get baseUrl(): string {
		return `http://127.0.0.1:${this.port}`;
	}

	/** Application origin used by the browser guest policy; before boot it is empty. */
	baseUrlForBrowser(): string | undefined {
		return this.port > 0 ? this.baseUrl : undefined;
	}

	private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
		try {
			if (!this.acceptsOrigin(req)) {
				res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
				res.end('forbidden origin');
				return;
			}
			if (req.method === 'OPTIONS') {
				res.writeHead(204, this.corsResponseHeaders(req));
				res.end();
				return;
			}
			const url = req.url ?? '/';
			const pathname = url.split('?')[0];
			if (pathname === '/') {
				await this.forwardHost(req, res, DSH_SESSION.render);
				return;
			}
			// EditorPeer control surface (hello / launch / inbox / 鈥?.
			if (pathname.startsWith(`${DSH_SESSION_ROOT}/`)) {
				await this.forwardHost(req, res, url);
				return;
			}
			// Data plane: Host-native paths (no /dsh-ide/web dual-forward).
			await this.forwardHost(req, res, url);
		} catch (error) {
			if (!res.headersSent) {
				res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
			}
			res.end(error instanceof Error ? error.message : String(error));
		}
	}

	/**
	 * Streaming hop to Host with editor credential injected in the main process.
	 */
	private async forwardHost(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
		const endpoint = dshLink.endpoint();
		const credential = dshLink.credential();
		if (endpoint === undefined || credential === undefined) {
			res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
			res.end('dsh editor peer is not ready');
			return;
		}
		const headers: Record<string, string | string[]> = {};
		for (const [key, value] of Object.entries(req.headers)) {
			if (value === undefined || key === 'host' || key === 'connection' || key === 'authorization') {
				continue;
			}
			if (key === 'origin' || key === 'referer' || key.startsWith('sec-fetch-')) {
				continue;
			}
			if (key === 'transfer-encoding') {
				continue;
			}
			headers[key] = value;
		}
		headers.host = `${endpoint.host}:${endpoint.port}`;
		headers.authorization = dshEditorAuthorization(credential);

		const upstream = httpRequest({
			host: endpoint.host,
			port: endpoint.port,
			path,
			method: req.method ?? 'GET',
			headers,
		});
		const close = () => upstream.destroy();
		req.on('aborted', close);
		res.on('close', close);
		upstream.on('response', (response) => {
			const outHeaders: Record<string, string | string[]> = {};
			for (const [name, value] of Object.entries(response.headers)) {
				if (value !== undefined) {
					outHeaders[name] = value;
				}
			}
			delete outHeaders.connection;
			delete outHeaders['transfer-encoding'];
			delete outHeaders['keep-alive'];
			delete outHeaders['access-control-allow-origin'];
			delete outHeaders['access-control-allow-headers'];
			delete outHeaders['access-control-allow-methods'];
			delete outHeaders['access-control-allow-credentials'];
			delete outHeaders['access-control-expose-headers'];
			Object.assign(outHeaders, this.corsResponseHeaders(req));
			res.writeHead(response.statusCode ?? 502, outHeaders);
			response.pipe(res);
		});
		upstream.on('error', (error) => {
			if (!res.headersSent) {
				res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
				res.end(error instanceof Error ? error.message : String(error));
			} else {
				res.destroy();
			}
		});
		req.pipe(upstream);
	}

	/** Raw upgrade relay: every page websocket goes to the Host, never to a second backend. */
	private proxyUpgrade(req: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer): void {
		const endpoint = dshLink.endpoint();
		const credential = dshLink.credential();
		if (endpoint === undefined || credential === undefined) {
			socket.destroy();
			return;
		}
		const url = req.url ?? '/';
		const pathname = url.split('?')[0];
		// Historical mux alias or Host-native mux path 鈫?official Host mux.
		const target = pathname === endpoint.wsPath || pathname === DSH_REMOTE_STREAM_MUX_PATH
			? DSH_REMOTE_STREAM_MUX_PATH
			: url;
		if (target.startsWith(`${DSH_SESSION_ROOT}/`)) {
			socket.destroy();
			return;
		}
		const headers: Record<string, string> = {};
		for (const [key, value] of Object.entries(req.headers)) {
			if (value === undefined || key === 'host' || key === 'connection') {
				continue;
			}
			headers[key] = Array.isArray(value) ? value.join(', ') : value;
		}
		headers.host = `${endpoint.host}:${endpoint.port}`;
		headers.connection = 'Upgrade';
		headers.upgrade = req.headers.upgrade ?? 'websocket';
		headers.origin = `http://${endpoint.host}:${endpoint.port}`;
		headers.authorization = dshEditorAuthorization(credential);

		const upstream = httpRequest({
			host: endpoint.host,
			port: endpoint.port,
			path: target,
			headers,
			method: 'GET',
		});
		upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
			const lines = [`HTTP/1.1 ${response.statusCode} ${response.statusMessage ?? ''}`];
			for (let i = 0; i < response.rawHeaders.length; i += 2) {
				lines.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}`);
			}
			socket.write(`${lines.join('\r\n')}\r\n\r\n`);
			if (upstreamHead.length > 0) {
				socket.write(upstreamHead);
			}
			if (head.length > 0) {
				upstreamSocket.write(head);
			}
			const close = () => {
				socket.destroy();
				upstreamSocket.destroy();
			};
			socket.on('error', close);
			upstreamSocket.on('error', close);
			socket.on('close', close);
			upstreamSocket.on('close', close);
			socket.pipe(upstreamSocket);
			upstreamSocket.pipe(socket);
		});
		upstream.on('response', () => socket.destroy());
		upstream.on('error', () => socket.destroy());
		upstream.end();
	}
}

/** One Origin per main process. */
export const dshOrigin = new DshOrigin();
