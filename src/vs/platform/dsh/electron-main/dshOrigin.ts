/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import type { IDshBootPayload, IDshRouteTable } from '../common/dshProtocol.js';
import { DSH_DOOR, DSH_DOOR_ROOT, dshIdeAuthorization } from '../common/dshProtocol.js';
import { DSH_REMOTE_STREAM_MUX_PATH } from '../common/dshConnectionRecovery.js';
import { extractDshBootManifest, extractDshShellBoot, filterDshBootHtml } from './dshBootHtml.js';
import { dshLink } from './dshLink.js';

/**
 * The local origin the renderer sees.
 *
 * It is not a second backend: every request it receives is forwarded to the
 * door with the door's ticket, and the Host address never reaches the page.
 * The page is served from here, so its own relative URLs resolve here too.
 */
export class DshOrigin {

	private server: Server | undefined;
	private starting: Promise<string> | undefined;
	private port = 0;

	async boot(): Promise<IDshBootPayload> {
		const baseUrl = await this.ensureServer();
		const response = await dshLink.fetchDoor(DSH_DOOR.render, { method: 'GET' });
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
			wsPath: endpoint?.wsPath ?? DSH_DOOR.ws,
			...(shell === undefined ? {} : { shell: { ...shell, ...(routes === undefined ? {} : { routes }) } }),
		};
	}

	private async readRouteTable(): Promise<IDshRouteTable | undefined> {
		try {
			const response = await dshLink.fetchDoor(DSH_DOOR.routes, { method: 'GET' });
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
			// No Origin header: not a CORS browser hop; omit ACAO.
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
	 * CORS headers for workbench → Origin hops.
	 *
	 * Plugins (archive manager, builtin browser, account) send custom headers
	 * and credentialed fetches from `vscode-file://`. A fixed allow-headers list
	 * of only content-type/authorization fails preflight; omitting credentials
	 * fails `credentials: 'include'`. Echo the request's Access-Control-Request-
	 * Headers and always pair ACAO with Allow-Credentials for allowed origins.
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
				await this.forwardDoor(req, res, DSH_DOOR.render);
				return;
			}
			// Door control paths are kept reachable for diagnostics and the route
			// table; page traffic itself only uses `/api`, `/plugins`, `/assets`
			// and plugin web routes.
			if (pathname.startsWith(`${DSH_DOOR_ROOT}/`)) {
				await this.forwardDoor(req, res, url);
				return;
			}
			await this.forwardDoor(req, res, `${DSH_DOOR.web}${url}`);
		} catch (error) {
			if (!res.headersSent) {
				res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
			}
			res.end(error instanceof Error ? error.message : String(error));
		}
	}

	/**
	 * One streaming hop to the door. Unlike the old asset/API split this keeps
	 * the request method, body, headers and every response byte; the door then
	 * chooses resource or real Host dispatch from its route table.
	 */
	private async forwardDoor(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
		const endpoint = dshLink.endpoint();
		if (endpoint === undefined) {
			res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
			res.end('dsh endpoint is not ready');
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
		headers.authorization = dshIdeAuthorization(endpoint.ticket);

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
			const outHeaders = { ...response.headers } as Record<string, string | string[]>;
			delete outHeaders.connection;
			delete outHeaders['transfer-encoding'];
			delete outHeaders['keep-alive'];
			// Drop Host CORS — it speaks Door/loopback origin, not vscode-file.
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
		if (endpoint === undefined) {
			socket.destroy();
			return;
		}
		const url = req.url ?? '/';
		const pathname = url.split('?')[0];
		// The IDE's own transport keeps the historical mux path. Any other
		// upgrade path is a plugin route and goes to the Host's real upgrade
		// table, not through the door's single mux.
		const target = pathname === endpoint.wsPath
			? DSH_REMOTE_STREAM_MUX_PATH
			: url;
		if (target.startsWith(`${DSH_DOOR_ROOT}/`)) {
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
		// The Host validates the upgrade Origin against its own listener. The
		// renderer's origin is vscode-file://, which never matches it, so speak
		// as the Host origin on the loopback hop.
		headers.origin = `http://${endpoint.host}:${endpoint.port}`;
		// Ticket only in Authorization — never in the URL query.
		headers.authorization = dshIdeAuthorization(endpoint.ticket);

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

export const dshOrigin = new DshOrigin();
