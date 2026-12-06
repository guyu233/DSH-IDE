/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { readFileSync, statSync, watchFile, unwatchFile } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Emitter } from '../../../base/common/event.js';

import { DSH_DOOR, dshIdeAuthorization, type IDshEndpoint, type IDshEndpointInfo, type IDshHello, type IDshIdeCapabilityJob, type IDshIdeCapabilityResult, type IDshLaunchResult, type IDshStatus } from '../common/dshProtocol.js';

const ENDPOINT_FILE = join(process.env['DSH_HOME'] ?? join(homedir(), '.dsh'), 'dsh-ide-endpoint.json');
const REQUEST_TIMEOUT_MS = 60_000;
const HELLO_TIMEOUT_MS = 5_000;

/**
 * The single DSH client in the main process.
 *
 * Everything that talks to the Host goes through here: the RPC service, the
 * boot proxy, and the local origin all share one endpoint cache and one ticket.
 * There is no second client, no second credential.
 */
export class DshLink {

	private cached: IDshEndpoint | undefined;
	private cachedStamp = '';
	private helloCache: { at: number; value: IDshHello } | undefined;
	private watching = false;

	private readonly _onDidChangeEndpoint = new Emitter<IDshEndpoint | undefined>();
	readonly onDidChangeEndpoint = this._onDidChangeEndpoint.event;

	constructor() {
		this.ensureWatch();
	}

	/** Invalidate caches when the plugin rewrites the endpoint file. */
	private ensureWatch(): void {
		if (this.watching) {
			return;
		}
		this.watching = true;
		try {
			watchFile(ENDPOINT_FILE, { interval: 1000 }, () => {
				this.invalidateCache();
				this._onDidChangeEndpoint.fire(this.endpoint());
			});
		} catch {
			this.watching = false;
		}
	}

	invalidateCache(): void {
		this.cached = undefined;
		this.cachedStamp = '';
		this.helloCache = undefined;
	}

	dispose(): void {
		if (this.watching) {
			try {
				unwatchFile(ENDPOINT_FILE);
			} catch { /* ignore */ }
			this.watching = false;
		}
		this._onDidChangeEndpoint.dispose();
	}

	/** Read (and cache by mtime) the endpoint file the plugin publishes. */
	endpoint(): IDshEndpoint | undefined {
		this.ensureWatch();
		let raw: string;
		let stamp: string;
		try {
			raw = readFileSync(ENDPOINT_FILE, 'utf8');
			stamp = `${statSync(ENDPOINT_FILE).mtimeMs}:${raw.length}`;
		} catch {
			this.cached = undefined;
			this.cachedStamp = '';
			return undefined;
		}
		if (this.cached !== undefined && stamp === this.cachedStamp) {
			return this.cached;
		}
		try {
			const parsed = JSON.parse(raw) as Partial<IDshEndpoint>;
			if (parsed.version !== undefined && parsed.version !== 1) {
				this.cached = undefined;
				this.cachedStamp = '';
				return undefined;
			}
			if (typeof parsed.port !== 'number' || !Number.isInteger(parsed.port) || parsed.port <= 0 || parsed.port > 65535) {
				this.cached = undefined;
				this.cachedStamp = '';
				return undefined;
			}
			if (typeof parsed.ticket !== 'string' || parsed.ticket.length === 0) {
				this.cached = undefined;
				this.cachedStamp = '';
				return undefined;
			}
			const host = parsed.host ?? '127.0.0.1';
			if (host !== '127.0.0.1' && host !== 'localhost') {
				this.cached = undefined;
				this.cachedStamp = '';
				return undefined;
			}
			this.cached = {
				version: parsed.version ?? 1,
				host,
				port: parsed.port,
				ticket: parsed.ticket,
				renderPath: parsed.renderPath ?? DSH_DOOR.render,
				apiBase: parsed.apiBase ?? DSH_DOOR.api,
				assetBase: parsed.assetBase ?? DSH_DOOR.asset,
				wsPath: parsed.wsPath ?? DSH_DOOR.ws,
				pid: parsed.pid ?? -1,
				idePid: typeof parsed.idePid === 'number' ? parsed.idePid : null,
				updatedAt: parsed.updatedAt ?? '',
			};
			this.cachedStamp = stamp;
			this.helloCache = undefined;
			return this.cached;
		} catch {
			this.cached = undefined;
			this.cachedStamp = '';
			return undefined;
		}
	}

	async status(): Promise<IDshStatus> {
		const endpoint = this.endpoint();
		if (endpoint === undefined) {
			return { endpoint: undefined, reachable: false, detail: `no endpoint at ${ENDPOINT_FILE}` };
		}
		const info: IDshEndpointInfo = {
			version: endpoint.version,
			host: endpoint.host,
			port: endpoint.port,
			renderPath: endpoint.renderPath,
			apiBase: endpoint.apiBase,
			assetBase: endpoint.assetBase,
			wsPath: endpoint.wsPath,
			pid: endpoint.pid,
			idePid: endpoint.idePid ?? null,
			updatedAt: endpoint.updatedAt,
		};
		try {
			const hello = await this.hello();
			return { endpoint: info, reachable: hello.ok, detail: hello.state.phase };
		} catch (error) {
			return { endpoint: info, reachable: false, detail: error instanceof Error ? error.message : String(error) };
		}
	}

	async hello(force = false): Promise<IDshHello> {
		if (!force && this.helloCache !== undefined && Date.now() - this.helloCache.at < 5_000) {
			return this.helloCache.value;
		}
		const response = await this.fetchDoor(DSH_DOOR.hello, { method: 'GET' }, HELLO_TIMEOUT_MS);
		if (!response.ok) {
			throw new Error(`dsh door hello failed (${response.status})`);
		}
		const hello = await response.json() as IDshHello;
		if (hello.ok !== true) {
			throw new Error('dsh door rejected the ticket');
		}
		this.helloCache = { at: Date.now(), value: hello };
		return hello;
	}

	/** One unary RPC through the door. */
	async request<T>(method: string, args: unknown, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
		const endpoint = this.endpoint();
		if (endpoint === undefined) {
			throw new Error(`dsh door not published (${ENDPOINT_FILE} is missing)`);
		}
		const path = `${endpoint.apiBase}/${method}`;
		const envelope = {
			type: 'client-request',
			rpcId: randomUUID(),
			method,
			payload: { args },
		};
		const body = JSON.stringify(envelope);
		const response = await this.fetchDoor(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body,
		}, timeoutMs);

		if (response.status === 401) {
			// Host restarted with a new ticket: clear cache, re-read once, retry once.
			this.invalidateCache();
			await this.hello(true);
			const retry = await this.fetchDoor(path, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body,
			}, timeoutMs);
			return this.unwrap<T>(retry);
		}
		return this.unwrap<T>(response);
	}

	/**
	 * Ask the door to focus or open the IDE window.
	 * Pass an absolute workspace folder, or omit for focus-only.
	 * Never uses hello.appDir as a workspace path.
	 */
	async launch(workspacePath?: string): Promise<IDshLaunchResult> {
		if (this.endpoint() === undefined) {
			return { ok: false, error: `dsh door not published (${ENDPOINT_FILE} is missing)` };
		}
		try {
			const payload: { app: string; path?: string } = { app: 'dsh-ide' };
			if (typeof workspacePath === 'string' && workspacePath.trim().length > 0) {
				payload.path = workspacePath.trim();
			}
			const response = await this.fetchDoor(DSH_DOOR.launch, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload),
			}, REQUEST_TIMEOUT_MS);
			if (!response.ok) {
				const text = await response.text().catch(() => '');
				return { ok: false, error: `launch failed (${response.status})${text ? `: ${text.slice(0, 200)}` : ''}` };
			}
			return await response.json() as IDshLaunchResult;
		} catch (error) {
			return { ok: false, error: error instanceof Error ? error.message : String(error) };
		}
	}

	/**
	 * Long-poll Host→IDE capability inbox. Returns null on empty timeout.
	 * Caller should loop; tickets never leave this process.
	 */
	async pollCapability(timeoutMs = 25_000): Promise<IDshIdeCapabilityJob | null> {
		const clamped = Math.min(Math.max(timeoutMs, 1_000), 55_000);
		// Door wait + network slack so AbortSignal.timeout does not race the server.
		const response = await this.fetchDoor(
			`${DSH_DOOR.inbox}?timeoutMs=${clamped}`,
			{ method: 'GET' },
			clamped + 5_000,
		);
		if (response.status === 401) {
			this.invalidateCache();
			await this.hello(true);
			const retry = await this.fetchDoor(
				`${DSH_DOOR.inbox}?timeoutMs=${clamped}`,
				{ method: 'GET' },
				clamped + 5_000,
			);
			return this.unwrapInbox(retry);
		}
		return this.unwrapInbox(response);
	}

	/** Post a capability job result back to the Host tool waiter. */
	async reportCapabilityResult(result: IDshIdeCapabilityResult): Promise<void> {
		const response = await this.fetchDoor(DSH_DOOR.result, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(result),
		}, REQUEST_TIMEOUT_MS);
		if (response.status === 401) {
			this.invalidateCache();
			await this.hello(true);
			const retry = await this.fetchDoor(DSH_DOOR.result, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(result),
			}, REQUEST_TIMEOUT_MS);
			if (!retry.ok) {
				const text = await retry.text().catch(() => '');
				throw new Error(`dsh capability result failed (${retry.status}): ${text.slice(0, 200)}`);
			}
			return;
		}
		if (!response.ok) {
			const text = await response.text().catch(() => '');
			throw new Error(`dsh capability result failed (${response.status}): ${text.slice(0, 200)}`);
		}
	}

	private async unwrapInbox(response: Response): Promise<IDshIdeCapabilityJob | null> {
		const text = await response.text();
		if (!response.ok) {
			throw new Error(`dsh inbox failed (${response.status}): ${text.slice(0, 200)}`);
		}
		let parsed: { ok?: boolean; job?: IDshIdeCapabilityJob | null };
		try {
			parsed = JSON.parse(text) as { ok?: boolean; job?: IDshIdeCapabilityJob | null };
		} catch {
			throw new Error(`dsh inbox returned non-JSON: ${text.slice(0, 200)}`);
		}
		if (parsed.ok !== true) {
			throw new Error(`dsh inbox rejected: ${text.slice(0, 200)}`);
		}
		return parsed.job ?? null;
	}

	/** Fetch a door path with the ticket; used by the boot proxy. */
	async fetchDoor(path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
		const endpoint = this.endpoint();
		if (endpoint === undefined) {
			throw new Error(`dsh door not published (${ENDPOINT_FILE} is missing)`);
		}
		const headers = new Headers(init.headers);
		headers.set('authorization', dshIdeAuthorization(endpoint.ticket));
		return fetch(`http://${endpoint.host}:${endpoint.port}${path}`, {
			...init,
			headers,
			signal: AbortSignal.timeout(timeoutMs),
		});
	}

	private async unwrap<T>(response: Response): Promise<T> {
		const text = await response.text();
		if (!response.ok) {
			throw new Error(`dsh rpc failed (${response.status}): ${text.slice(0, 200)}`);
		}
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch {
			throw new Error(`dsh rpc returned non-JSON: ${text.slice(0, 200)}`);
		}
		const result = (parsed as { result?: { ok?: boolean; value?: unknown; error?: unknown } }).result;
		if (result !== undefined && typeof result.ok === 'boolean') {
			if (result.ok) {
				return result.value as T;
			}
			throw new Error(`dsh rpc error: ${JSON.stringify(result.error).slice(0, 300)}`);
		}
		return parsed as T;
	}
}

/** One link per main process: the only client there is. */
export const dshLink = new DshLink();
