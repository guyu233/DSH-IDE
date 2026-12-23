/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { readFileSync, statSync, watchFile, unwatchFile } from 'node:fs';
import { homedir } from 'node:os';
import { join } from '../../../base/common/path.js';
import { randomUUID } from 'node:crypto';
import { Emitter } from '../../../base/common/event.js';

import { DSH_REMOTE_STREAM_MUX_PATH } from '../common/dshConnectionRecovery.js';
import { DSH_SESSION, dshEditorAuthorization, type IDshEditorCredential, type IDshEndpoint, type IDshEndpointInfo, type IDshHello, type IDshIdeCapabilityJob, type IDshIdeCapabilityResult, type IDshLaunchResult, type IDshStatus } from '../common/dshProtocol.js';

const DSH_HOME = process.env['DSH_HOME'] ?? join(homedir(), '.dsh');
const ENDPOINT_FILE = join(DSH_HOME, 'dsh-ide-endpoint.json');
const CREDENTIAL_FILE = join(DSH_HOME, 'dsh-ide-editor-credential.json');
const REQUEST_TIMEOUT_MS = 60_000;
const HELLO_TIMEOUT_MS = 5_000;

/**
 * The single DSH client in the main process (Scheme D / EditorPeer).
 *
 * Discovery is ticketless; the editor credential stays in this process only.
 * Control methods use `/dsh-ide/*`; data plane uses Host-native paths.
 */
export class DshLink {

	private cached: IDshEndpoint | undefined;
	private cachedStamp = '';
	private cachedCredential: string | undefined;
	private cachedCredentialStamp = '';
	private helloCache: { at: number; value: IDshHello } | undefined;
	private watching = false;

	private readonly _onDidChangeEndpoint = new Emitter<IDshEndpoint | undefined>();
	readonly onDidChangeEndpoint = this._onDidChangeEndpoint.event;

	constructor() {
		this.ensureWatch();
	}

	/** Invalidate caches when the plugin rewrites discovery or credential files. */
	private ensureWatch(): void {
		if (this.watching) {
			return;
		}
		this.watching = true;
		const onChange = () => {
			this.invalidateCache();
			this._onDidChangeEndpoint.fire(this.endpoint());
		};
		try {
			watchFile(ENDPOINT_FILE, { interval: 1000 }, onChange);
			watchFile(CREDENTIAL_FILE, { interval: 1000 }, onChange);
		} catch {
			this.watching = false;
		}
	}

	invalidateCache(): void {
		this.cached = undefined;
		this.cachedStamp = '';
		this.cachedCredential = undefined;
		this.cachedCredentialStamp = '';
		this.helloCache = undefined;
	}

	dispose(): void {
		if (this.watching) {
			try {
				unwatchFile(ENDPOINT_FILE);
				unwatchFile(CREDENTIAL_FILE);
			} catch { /* ignore */ }
			this.watching = false;
		}
		this._onDidChangeEndpoint.dispose();
	}

	/** Read (and cache by mtime) the ticketless endpoint file the plugin publishes. */
	endpoint(): IDshEndpoint | undefined {
		this.ensureWatch();
		let raw: string;
		let stamp: string;
		try {
			// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
			raw = readFileSync(ENDPOINT_FILE, 'utf8');
			// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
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
			const parsed = JSON.parse(raw) as Partial<IDshEndpoint> & { ticket?: unknown };
			// Product green: version 2+, no ticket field.
			if (parsed.version !== 2) {
				this.cached = undefined;
				this.cachedStamp = '';
				return undefined;
			}
			if (parsed.ticket !== undefined) {
				this.cached = undefined;
				this.cachedStamp = '';
				return undefined;
			}
			if (typeof parsed.port !== 'number' || !Number.isInteger(parsed.port) || parsed.port <= 0 || parsed.port > 65535) {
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
				version: 2,
				host,
				port: parsed.port,
				peerId: typeof parsed.peerId === 'string' ? parsed.peerId : undefined,
				authScheme: typeof parsed.authScheme === 'string' ? parsed.authScheme : 'DshEditor',
				renderPath: parsed.renderPath ?? DSH_SESSION.render,
				apiBase: parsed.apiBase ?? '/api',
				assetBase: parsed.assetBase ?? '/assets',
				wsPath: parsed.wsPath ?? DSH_REMOTE_STREAM_MUX_PATH,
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

	/**
	 * Main-process editor credential (never exposed to the renderer).
	 * Prefer `DSH_EDITOR_CREDENTIAL` from L2 spawn env; fall back to credential file.
	 */
	credential(): string | undefined {
		const fromEnv = process.env['DSH_EDITOR_CREDENTIAL'];
		if (typeof fromEnv === 'string' && fromEnv.length > 0) {
			return fromEnv;
		}
		this.ensureWatch();
		let raw: string;
		let stamp: string;
		try {
			// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
			raw = readFileSync(CREDENTIAL_FILE, 'utf8');
			// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
			stamp = `${statSync(CREDENTIAL_FILE).mtimeMs}:${raw.length}`;
		} catch {
			this.cachedCredential = undefined;
			this.cachedCredentialStamp = '';
			return undefined;
		}
		if (this.cachedCredential !== undefined && stamp === this.cachedCredentialStamp) {
			return this.cachedCredential;
		}
		try {
			const parsed = JSON.parse(raw) as Partial<IDshEditorCredential>;
			if (typeof parsed.credential !== 'string' || parsed.credential.length === 0) {
				this.cachedCredential = undefined;
				this.cachedCredentialStamp = '';
				return undefined;
			}
			this.cachedCredential = parsed.credential;
			this.cachedCredentialStamp = stamp;
			return this.cachedCredential;
		} catch {
			this.cachedCredential = undefined;
			this.cachedCredentialStamp = '';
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
			peerId: endpoint.peerId,
			renderPath: endpoint.renderPath,
			apiBase: endpoint.apiBase,
			assetBase: endpoint.assetBase,
			wsPath: endpoint.wsPath,
			pid: endpoint.pid,
			idePid: endpoint.idePid ?? null,
			updatedAt: endpoint.updatedAt,
		};
		if (this.credential() === undefined) {
			return { endpoint: info, reachable: false, detail: `no editor credential at ${CREDENTIAL_FILE}` };
		}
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
		const response = await this.fetchPeer(DSH_SESSION.hello, { method: 'GET' }, HELLO_TIMEOUT_MS);
		if (!response.ok) {
			throw new Error(`dsh peer hello failed (${response.status})`);
		}
		const hello = await response.json() as IDshHello;
		if (hello.ok !== true) {
			throw new Error('dsh peer rejected the editor credential');
		}
		this.helloCache = { at: Date.now(), value: hello };
		return hello;
	}

	/** One unary RPC through the Host `/api` channel (EditorPeer identity). */
	async request<T>(method: string, args: unknown, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
		const endpoint = this.endpoint();
		if (endpoint === undefined) {
			throw new Error(`dsh peer not published (${ENDPOINT_FILE} is missing)`);
		}
		const path = `${endpoint.apiBase}/${method}`;
		const envelope = {
			type: 'client-request',
			rpcId: randomUUID(),
			method,
			payload: { args },
		};
		const body = JSON.stringify(envelope);
		const response = await this.fetchPeer(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body,
		}, timeoutMs);

		if (response.status === 401) {
			this.invalidateCache();
			throw new Error('dsh peer unauthorized (credential/generation mismatch); wait for new session');
		}
		return this.unwrap<T>(response);
	}

	/**
	 * Ask the peer session to focus or open the IDE window.
	 * Pass an absolute workspace folder, or omit for intentional focus (`focus: true`).
	 */
	async launch(workspacePath?: string, options?: { focus?: boolean }): Promise<IDshLaunchResult> {
		if (this.endpoint() === undefined) {
			return { ok: false, error: `dsh peer not published (${ENDPOINT_FILE} is missing)` };
		}
		try {
			// AO-17 P1: focus:false = background auto-window on a windowless UI job (no focus steal); default stays true.
			const payload: { app: string; path?: string; focus: boolean } = { app: 'dsh-ide', focus: options?.focus !== false };
			if (typeof workspacePath === 'string' && workspacePath.trim().length > 0) {
				payload.path = workspacePath.trim();
			}
			const response = await this.fetchPeer(DSH_SESSION.launch, {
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
	 * Long-poll Host鈫扞DE capability inbox. Returns null on empty timeout.
	 * Caller should loop; credentials never leave this process.
	 */
	async pollCapability(timeoutMs = 25_000): Promise<IDshIdeCapabilityJob | null> {
		const clamped = Math.min(Math.max(timeoutMs, 1_000), 55_000);
		const response = await this.fetchPeer(
			`${DSH_SESSION.inbox}?timeoutMs=${clamped}`,
			{ method: 'GET' },
			clamped + 5_000,
		);
		if (response.status === 401) {
			this.invalidateCache();
			throw new Error('dsh peer unauthorized (credential/generation mismatch); wait for new session');
		}
		return this.unwrapInbox(response);
	}

	/** Post a capability job result back to the Host tool waiter. */
	async reportCapabilityResult(result: IDshIdeCapabilityResult): Promise<void> {
		const response = await this.fetchPeer(DSH_SESSION.result, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(result),
		}, REQUEST_TIMEOUT_MS);
		if (response.status === 401) {
			this.invalidateCache();
			throw new Error('dsh peer unauthorized (credential/generation mismatch); wait for new session');
		}
		if (!response.ok) {
			const text = await response.text().catch(() => '');
			throw new Error(`dsh capability result failed (${response.status}): ${text.slice(0, 200)}`);
		}
	}

	/** AO-17 P0: report one window lifecycle event to the Host window registry (C1 `windowEvent`). */
	async reportWindowEvent(event: { readonly type: string; readonly windowId?: string; readonly workspace?: string | null; readonly focused?: boolean; readonly rendererPid?: number | null }): Promise<void> {
		const response = await this.fetchPeer(DSH_SESSION.windowEvent, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(event),
		}, REQUEST_TIMEOUT_MS);
		if (response.status === 401) {
			this.invalidateCache();
			throw new Error('dsh peer unauthorized (credential/generation mismatch); wait for new session');
		}
		if (!response.ok) {
			const text = await response.text().catch(() => '');
			throw new Error(`dsh window event failed (${response.status}): ${text.slice(0, 200)}`);
		}
	}

	/** Fire-and-forget IDE→Host notify (editor context dirty, …). */
	async notifyIde(event: { readonly kind: string }): Promise<void> {
		const response = await this.fetchPeer(DSH_SESSION.notify, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(event),
		}, REQUEST_TIMEOUT_MS);
		if (response.status === 401) {
			this.invalidateCache();
			throw new Error('dsh peer unauthorized (credential/generation mismatch); wait for new session');
		}
		if (!response.ok) {
			const text = await response.text().catch(() => '');
			throw new Error(`dsh notify failed (${response.status}): ${text.slice(0, 200)}`);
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

	/** Fetch a Host/session path with the editor credential; used by Origin and boot. */
	async fetchPeer(path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
		const endpoint = this.endpoint();
		const credential = this.credential();
		if (endpoint === undefined) {
			throw new Error(`dsh peer not published (${ENDPOINT_FILE} is missing)`);
		}
		if (credential === undefined) {
			throw new Error(`dsh editor credential missing (${CREDENTIAL_FILE})`);
		}
		const headers = new Headers(init.headers);
		headers.set('authorization', dshEditorAuthorization(credential));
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
