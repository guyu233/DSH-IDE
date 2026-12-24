/*--------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * AO-17 P2 (LSH) — IDE-main half of the language-service host wiring.
 *
 * Windowless `ide.diagnostics` / `ide.format` jobs reach the headless executor with an `lsh` port.
 * This module owns the pool of bundled language servers (JSON / CSS / HTML) over stdio:
 * at most `maxServers` sessions (LRU), each idle-reaped after `idleMs`.
 * The server scripts are resolved by the caller from the app root, so the same code works from
 * the staged tree and from the installed runtime.
 *
 * Servers run with ELECTRON_RUN_AS_NODE=1 (plain node semantics, no window).
 */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';

export interface DshLshServerResolution { readonly script: string; readonly languageId: string; readonly args?: readonly string[]; /** AO-17 P2 TS/JS: the bundled TypeScript tsserver uses its own line-JSON request / framed-event protocol instead of LSP. */ readonly protocol?: 'lsp' | 'tsserver' }

/**
 * AO-17 P2 batch 29: configurable LSP table (plan 33 §7.2「其他语言：可配置 LSP 表：命令 + args + 扩展名」).
 * The Host `lshLanguages` config is a JSON string: an array of entries
 * `{ languageId: string; extensions: string[]; script: string; args?: string[]; protocol?: 'lsp' | 'tsserver' }`.
 * Absolute paths are used as-is (an operator-installed server such as pyright / gopls); a relative path is
 * resolved against the staged app root so the bundled default table and operator servers share one shape.
 * Invalid entries are dropped (never throw): an unknown language or unconfigured extension must keep answering
 * `no-language-service` rather than pretend to work.
 */
export interface DshLshLanguageEntry { readonly languageId: string; readonly extensions: readonly string[]; readonly script: string; readonly args?: readonly string[]; readonly protocol?: 'lsp' | 'tsserver'; /** AO-17 P2 batch 43 (plan 33 §7.2 可配置 LSP 表「命令 + args + 扩展名 + workspace 根标记」): marker names (files or directories, relative to the workspace root) that must exist for this entry to apply. Absent/empty → no gating. */ readonly rootMarkers?: readonly string[] }

function normalizeDshLshExtension(ext: string): string | undefined {
	const e = ext.trim().toLowerCase();
	if (e === '') return undefined;
	return e.startsWith('.') ? e : '.' + e;
}

/** Parse the `lshLanguages` JSON text into a validated table (returns [] for absent/invalid input). */
export function parseDshLshLanguages(raw: string | undefined | null): DshLshLanguageEntry[] {
	if (typeof raw !== 'string' || raw.trim() === '') return [];
	let parsed: unknown;
	try { parsed = JSON.parse(raw); } catch { return []; }
	if (!Array.isArray(parsed)) return [];
	const out: DshLshLanguageEntry[] = [];
	for (const item of parsed) {
		if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
		const it = item as Record<string, unknown>;
		const languageId = typeof it.languageId === 'string' ? it.languageId.trim() : '';
		const script = typeof it.script === 'string' ? it.script.trim() : '';
		const rawExt = it.extensions;
		const exts: string[] = [];
		if (Array.isArray(rawExt)) { for (const e of rawExt) if (typeof e === 'string') { const n = normalizeDshLshExtension(e); if (n !== undefined && !exts.includes(n)) exts.push(n); } }
		if (languageId === '' || script === '' || exts.length === 0) continue;
		const rawArgs = it.args;
		const args: string[] = [];
		if (Array.isArray(rawArgs)) { for (const a of rawArgs) if (typeof a === 'string') args.push(a); }
		const protocol = it.protocol === 'tsserver' ? 'tsserver' as const : 'lsp' as const;
		// AO-17 P2 batch 43: optional workspace root markers (plan 33 §7.2). Non-string/blank/unsafe entries are dropped; an empty result means no gating.
		const rawMarkers = it.rootMarkers;
		const markers: string[] = [];
		if (Array.isArray(rawMarkers)) { for (const m of rawMarkers) { if (typeof m !== 'string') continue; const t = m.trim().replace(/\\/g, '/'); if (t === '' || t.includes('..') || t.startsWith('/') || t.includes(':')) continue; if (!markers.includes(t)) markers.push(t); } }
		out.push({ languageId, extensions: exts, script, ...(args.length > 0 ? { args } : {}), protocol, ...(markers.length > 0 ? { rootMarkers: markers } : {}) });
	}
	return out;
}

function dshLshExtensionOf(path: string): string {
	const clean = path.replace(/\\/g, '/');
	const base = clean.slice(clean.lastIndexOf('/') + 1);
	const dot = base.lastIndexOf('.');
	return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

/** Resolve one path against a table of configured languages (first matching extension wins). */
export function resolveDshLshTable(
	table: readonly DshLshLanguageEntry[],
	path: string,
	appRoot?: string,
	opts?: { readonly workspaceRoot?: string; readonly hasMarker?: (workspaceRoot: string, marker: string) => boolean },
): DshLshServerResolution | undefined {
	const ext = dshLshExtensionOf(path);
	if (ext === '') return undefined;
	for (const entry of table) {
		if (!entry.extensions.includes(ext)) continue;
		// AO-17 P2 batch 43 (plan 33 §7.2 workspace 根标记): an entry with rootMarkers only applies when the workspace root contains at least one of its markers.
		if (entry.rootMarkers !== undefined && entry.rootMarkers.length > 0) {
			const root = opts?.workspaceRoot;
			if (typeof root !== 'string' || root.trim() === '') continue;
			const probe = opts?.hasMarker ?? ((ws: string, marker: string): boolean => { try { return existsSync(ws.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + marker); } catch { return false; } });
			let present = false;
			for (const marker of entry.rootMarkers) { if (probe(root, marker)) { present = true; break; } }
			if (!present) continue;
		}
		const isAbsolute = /^[A-Za-z]:[\\/]/.test(entry.script) || entry.script.startsWith('/') || entry.script.startsWith('\\\\');
		let rel = entry.script.replace(/\\/g, '/');
		while (rel.startsWith('./')) rel = rel.slice(2);
		while (rel.startsWith('/')) rel = rel.slice(1);
		const script = isAbsolute || appRoot === undefined ? entry.script : appRoot.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + rel;
		return { script, languageId: entry.languageId, ...(entry.args !== undefined ? { args: entry.args } : {}), protocol: entry.protocol ?? 'lsp' };
	}
	return undefined;
}

/** AO-17 P2 batch 31: pool limits a Host-published runtime settings payload may change in place. */
export interface DshLshRuntimePatch { idleMs?: number; maxServers?: number; startupTimeoutMs?: number; watchdogMs?: number; diagnosticQuietMs?: number; diagnosticMaxMs?: number }

/**
 * AO-17 P2 batch 31: parse one Host-published runtime settings document (never throws).
 *
 * Shape: `{ "lsh": { idleMs?, maxServers?, startupTimeoutMs?, watchdogMs?, languages? } }` (plan 33 §7.3 —
 * the Host rewrites this file when the plugin settings change and IDE main applies it to the live pool).
 * `languages` accepts either JSON text or an array; it is normalised through {@link parseDshLshLanguages}.
 * An empty / absent document is a typed refusal, not an empty patch, so a truncated write cannot silently
 * reset the pool limits. Unknown keys are ignored (forward compatible).
 */
export function parseRuntimeLshSettings(raw: string | undefined | null):
	{ ok: true; patch: DshLshRuntimePatch; clear: Array<keyof DshLshRuntimePatch>; languages?: DshLshLanguageEntry[] } | { ok: false; error: string } {
	if (typeof raw !== 'string' || raw.trim() === '') return { ok: false, error: 'runtime settings document is empty' };
	let parsed: unknown;
	try { parsed = JSON.parse(raw); } catch { return { ok: false, error: 'runtime settings document is not valid JSON' }; }
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'runtime settings document must be a JSON object' };
	const block = (parsed as { lsh?: unknown }).lsh;
	if (block === undefined || block === null) return { ok: true, patch: {}, clear: [] };
	if (typeof block !== 'object' || Array.isArray(block)) return { ok: false, error: 'runtime settings lsh block must be an object' };
	const src = block as Record<string, unknown>;
	const patch: DshLshRuntimePatch = {};
	const clear: Array<keyof DshLshRuntimePatch> = [];
	// Plugin-row keys map to pool limits; `idleMs` is also accepted so hand-written files can specify ms directly.
	const fields: Array<[string, string, keyof DshLshRuntimePatch, number]> = [
		['idleMinutes', 'idleMs', 'idleMs', 60000],
		['maxServers', 'maxServers', 'maxServers', 1],
		['startupTimeoutMs', 'startupTimeoutMs', 'startupTimeoutMs', 1],
		['watchdogMs', 'watchdogMs', 'watchdogMs', 1],
		['diagnosticQuietMs', 'diagnosticQuietMs', 'diagnosticQuietMs', 1],
		['diagnosticMaxMs', 'diagnosticMaxMs', 'diagnosticMaxMs', 1],
	];
	for (const [rowKey, msKey, target, factor] of fields) {
		const rawValue = src[rowKey] !== undefined ? src[rowKey] : src[msKey]; const unit = src[rowKey] !== undefined ? factor : 1;
		if (rawValue === undefined) { clear.push(target); continue; }
		if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue <= 0) return { ok: false, error: `runtime settings ${rowKey} must be a positive finite number` };
		patch[target] = Math.floor(rawValue * unit);
	}
	const rawLanguages = src.languages;
	if (rawLanguages === undefined) return { ok: true, patch, clear };
	if (rawLanguages !== null && typeof rawLanguages !== 'string' && !Array.isArray(rawLanguages)) return { ok: false, error: 'runtime settings languages must be JSON text or an array' };
	const asText = typeof rawLanguages === 'string' ? rawLanguages : JSON.stringify(rawLanguages);
	const languages = parseDshLshLanguages(asText);
	const wantsLanguages = typeof rawLanguages === 'string' ? rawLanguages.trim() !== '' : Array.isArray(rawLanguages) ? rawLanguages.length > 0 : false;
	if (languages.length === 0 && wantsLanguages) return { ok: false, error: 'runtime settings languages has no valid entry' };
	return { ok: true, patch, clear, ...(rawLanguages !== undefined ? { languages } : {}) };
}

export interface DshLshHostOptions {
	/** Resolve the language server for a workspace-relative file path; undefined → no-language-service. */
	resolveServer: (path: string, workspace?: string) => DshLshServerResolution | undefined;
	/** Spawn environment (defaults to process.env plus ELECTRON_RUN_AS_NODE). */
	env?: NodeJS.ProcessEnv;
	/** Idle time before a server is reaped (default 10 min). */
	idleMs?: number;
	/** Maximum concurrent language servers (default 2). */
	maxServers?: number;
	/** Language-server initialize timeout in ms (default 10000). */
	startupTimeoutMs?: number;
	/** AO-17 P2 batch 26: optional spawn/exit observer so the caller can register each language-server child in the Host process registry. */
	onProcess?: (event: { readonly kind: 'spawn' | 'exit'; readonly pid: number | undefined; readonly label: string }) => void;
	/** AO-17 P2 batch 30: watchdog ms for a call left in-flight on a stuck server (default 60000); the pool reaps it and answers a typed error. */
	watchdogMs?: number;
	/** AO-17 P2 batch 36: diagnostics quiet period after the first publishDiagnostics (plan 33 §6 `lsh.diagnosticQuietMs`, default 180 ms). */
	diagnosticQuietMs?: number;
	/** AO-17 P2 batch 36: overall diagnostics wait cap (plan 33 §6 `lsh.diagnosticMaxMs`, default 2500 ms). */
	diagnosticMaxMs?: number;
}

export interface DshLshHostPort {
	diagnostics(workspace: string, path: string, text: string, timeoutMs: number): Promise<{ ok: true; items: unknown[] } | { ok: false; error: string }>;
	format(workspace: string, path: string, text: string, timeoutMs: number): Promise<{ ok: true; text: string | null } | { ok: false; error: string }>;
	dispose(): void;
	/** AO-17 P2 batch 30: runtime reconfiguration (idleMs/maxServers/startupTimeoutMs/watchdogMs); invalid values are refused with a typed error and nothing changes. */
	reconfigure(patch: { idleMs?: number | null; maxServers?: number | null; startupTimeoutMs?: number | null; watchdogMs?: number | null; diagnosticQuietMs?: number | null; diagnosticMaxMs?: number | null }): { ok: boolean; error?: string };
	/** AO-17 P2 batch 30: observability snapshot of the pool (sizes, limits, reaped-stuck count). */
	stats(): { sessions: number; tsSessions: number; idleMs: number; maxServers: number; startupTimeoutMs: number; watchdogMs: number; diagnosticQuietMs: number; diagnosticMaxMs: number; reapedStuck: number };
	/** AO-17 P2 batch 35: diagnostics already published for documents of this workspace (plan 33 §7.3 workspace scope — no scan, only the cache). Items carry a workspace-relative `path`. */
	cachedDiagnostics(workspace: string): { ok: true; items: unknown[] } | { ok: false; error: string };
	/** AO-17 P2 batch 41 (plan 33 §7.3): forward `workspace/didChangeWatchedFiles` to the live LSP sessions of one workspace (type 1 created / 2 changed / 3 deleted); never spawns a server. Type 2/3 also drops that uri's cached diagnostics so the next workspace-scope read cannot serve a stale entry. Returns how many sessions were notified (0 = no live LSP session for that workspace). */
	notifyWatchedFiles?(workspace: string, changes: Array<{ readonly uri: string; readonly type: 1 | 2 | 3 }>): number;
	/** AO-17 P2 batch 42 (plan 33 §8.3 `lsh/status()`): live pool snapshot — one row per pooled language server with its workspace root, language id, pid, derived state and last-used time, plus the LRU eviction order (oldest first). Pure read: never spawns. */
	status(): { servers: Array<{ workspaceRoot: string; languageId: string; pid: number | null; state: 'starting' | 'idle' | 'busy' | 'exited'; lastUsedAt: number }>; lru: Array<{ workspaceRoot: string; languageId: string }> };
	/** AO-17 P2 batch 42 (plan 33 §8.3 `lsh/shutdown()`): graceful pool shutdown — LSP sessions get a `shutdown` request (bounded by graceMs) then an `exit` notification before their child is killed; tsserver sessions get their exit command + dispose. The host is disposed afterwards (no respawn). */
	shutdown(graceMs?: number): Promise<void>;
}

interface ActiveSession { readonly key: string; readonly pid?: number; starting?: boolean; lastUsedAt: number; docVersion: number; failureNoted: boolean; readonly child: ChildProcessWithoutNullStreams; readonly request: (method: string, params?: unknown, cancelAfterMs?: number) => Promise<{ result?: unknown; error?: { message?: string } }>; readonly notify: (method: string, params?: unknown) => void; readonly diag: Map<string, unknown[]>; readonly waiters: Map<string, ((published: boolean) => void)[]>; readonly docs: Map<string, { version: number; text: string }>; readonly dispose: () => void; alive: boolean; busy?: number; busySince?: number }

function frame(message: unknown): Buffer {
	const body = Buffer.from(JSON.stringify(message), 'utf8');
	return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

function fileUri(workspace: string, path: string): string {
	const full = (workspace.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + path.replace(/\\/g, '/').replace(/^\.\//, '')).replace(/^\/+/, '');
	return 'file:///' + full;
}

/**
 * AO-17 P2 batch 27: wait for a `textDocument/publishDiagnostics` notification for one URI, bounded by `timeoutMs`.
 *
 * The waiter always removes itself from the map (on publish, timeout, server exit or dispose), so a silent
 * server cannot leak closures across calls. The caller must turn `timeout` / `closed` into a typed error
 * instead of reporting `ok: true, items: []` (plan 33 §12.3: a server that does not answer is a typed error).
 */
export function awaitDiagnosticsPublish(
	waiters: Map<string, ((published: boolean) => void)[]>,
	uri: string,
	timeoutMs: number,
	quietMs = 0,
): Promise<'published' | 'timeout' | 'closed'> {
	return new Promise((resolve) => {
		let done = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let quietTimer: ReturnType<typeof setTimeout> | undefined;
		const settle = (outcome: 'published' | 'timeout' | 'closed'): void => {
			if (done) return;
			done = true;
			if (timer !== undefined) clearTimeout(timer);
			if (quietTimer !== undefined) clearTimeout(quietTimer);
			const list = waiters.get(uri);
			if (list !== undefined) { const at = list.indexOf(onPublish); if (at >= 0) list.splice(at, 1); if (list.length === 0) waiters.delete(uri); }
			resolve(outcome);
		};
		const onPublish = (published: boolean): void => {
			if (!published) { settle('closed'); return; }
			if (!(quietMs > 0)) { settle('published'); return; }
			// AO-17 P2 batch 34: quiet period — another publish for the same URI restarts the quiet window; the overall deadline still bounds the wait.
			if (quietTimer !== undefined) clearTimeout(quietTimer);
			quietTimer = setTimeout(() => settle('published'), quietMs);
		};
		const list = waiters.get(uri) ?? [];
		list.push(onPublish);
		waiters.set(uri, list);
		timer = setTimeout(() => settle('timeout'), Math.max(200, Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 200));
	});
}

/** AO-17 P2 batch 34: quiet period after the first publishDiagnostics for a URI (plan 33 §7.3: 180 ms) and the max open documents cached per server. */
export const DSH_LSH_DIAG_QUIET_MS = 180;
export const DSH_LSH_OPEN_DOC_LIMIT = 32;

export type DshLshDocumentAction = 'open' | 'change' | 'none';

/**
 * AO-17 P2 batch 34: pure document-sync decision for one request (plan 33 §7.3).
 * The first request for a URI opens the document; a later request with different text sends a full-text
 * didChange; identical text sends nothing. `didClose` is sent by the session when a document is evicted.
 */
export function nextDshLshDocumentAction(prev: { readonly text: string } | undefined, text: string): DshLshDocumentAction {
	if (prev === undefined) return 'open';
	return prev.text === text ? 'none' : 'change';
}


/**
 * AO-17 P2 TS/JS: the bundled TypeScript `tsserver` (typescript@6.0.3) is not an LSP server. It reads one-line JSON
 * requests `{seq,type:'request',command,arguments}` on stdin and writes Content-Length-framed events on stdout.
 * `open` -> `geterr` -> `syntaxDiag`/`semanticDiag` events, closed by `requestCompleted{request_seq}`. Diagnostics carry
 * 1-based {line,offset} positions. This helper spawns one server for a single diagnostics call and exits it afterwards.
 */

interface TsSession { readonly key: string; readonly pid?: number; starting?: boolean; lastUsedAt: number; readonly alive: boolean; busy?: number; busySince?: number; /** AO-17 P2 batch 44 (plan 33 §7.3 workspace scope): same published-diagnostics cache as an LSP session so cachedDiagnostics(workspace) also covers TS/JS. */ readonly diag: Map<string, unknown[]>; readonly dispose: () => void; readonly diagnostics: (full: string, text: string, scriptKind: string, timeoutMs: number) => Promise<{ ok: true; items: unknown[] } | { ok: false; error: string }>; readonly format: (full: string, text: string, scriptKind: string, timeoutMs: number) => Promise<{ ok: true; text: string } | { ok: false; error: string }>; }

function categorySeverity(c: unknown): string { return c === 'error' ? 'error' : c === 'warning' ? 'warning' : 'info'; }
function scriptKindOf(path: string): string { return /\.tsx$/i.test(path) ? 'TSX' : /\.jsx$/i.test(path) ? 'JSX' : /\.js$/i.test(path) ? 'JS' : 'TS'; }
function tsFullPath(workspace: string, path: string): string { return workspace.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + path.replace(/\\/g, '/').replace(/^\.\//, ''); }



export function createDshLshHost(options: DshLshHostOptions): DshLshHostPort {
	let idleMs = typeof options.idleMs === 'number' && options.idleMs > 0 ? options.idleMs : 10 * 60 * 1000;
	let maxServers = typeof options.maxServers === 'number' && options.maxServers > 0 ? Math.floor(options.maxServers) : 2;
	let startupTimeoutMs = typeof options.startupTimeoutMs === 'number' && options.startupTimeoutMs > 0 ? Math.floor(options.startupTimeoutMs) : 10000;
	let watchdogMs = typeof options.watchdogMs === 'number' && options.watchdogMs > 0 ? Math.floor(options.watchdogMs) : 60000;
	let diagnosticQuietMs = typeof options.diagnosticQuietMs === 'number' && options.diagnosticQuietMs > 0 ? Math.floor(options.diagnosticQuietMs) : DSH_LSH_DIAG_QUIET_MS;
	let diagnosticMaxMs = typeof options.diagnosticMaxMs === 'number' && options.diagnosticMaxMs > 0 ? Math.floor(options.diagnosticMaxMs) : 2500;
	let reapedStuck = 0;
	let watchdogTimer: ReturnType<typeof setTimeout> | undefined;
	const sessions = new Map<string, ActiveSession>();
	/** AO-17 P2 TS/JS: pooled tsserver sessions (line-JSON request protocol; same LRU/idle policy as LSP sessions). */
	const tsSessions = new Map<string, TsSession>();
	/** AO-17 P2: per-key failure backoff (1s→2s→4s…cap 30s) so a broken server is not respawned on every call. */
	const failures = new Map<string, { attempts: number; until: number }>();
	const backoffMs = (attempts: number): number => Math.min(30_000, 1000 * 2 ** Math.max(0, attempts - 1));
	const noteFailure = (key: string): void => { const prev = failures.get(key); const attempts = (prev?.attempts ?? 0) + 1; failures.set(key, { attempts, until: Date.now() + backoffMs(attempts) }); };
	let disposed = false; // AO-17 P2 batch 20: a disposed host never spawns again; every later call answers with a typed error.
	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	const clearIdle = (): void => { if (idleTimer !== undefined) { clearTimeout(idleTimer); idleTimer = undefined; } };
	const armIdle = (): void => {
		clearIdle();
		if (sessions.size === 0 && tsSessions.size === 0) return;
		idleTimer = setTimeout(() => {
			idleTimer = undefined;
			const now = Date.now();
			for (const [key, s] of [...sessions]) { if (now - s.lastUsedAt >= idleMs) { sessions.delete(key); s.dispose(); } }
			for (const [key, s] of [...tsSessions]) { if (now - s.lastUsedAt >= idleMs) { tsSessions.delete(key); s.dispose(); } }
			if (sessions.size > 0 || tsSessions.size > 0) armIdle();
		}, idleMs);
		(idleTimer as unknown as { unref?: () => void }).unref?.();
	};
	const clearWatchdog = (): void => { if (watchdogTimer !== undefined) { clearTimeout(watchdogTimer); watchdogTimer = undefined; } };
	const armWatchdog = (): void => {
		if (disposed || watchdogTimer !== undefined) return;
		let soonest: number | undefined;
		for (const s of [...sessions.values(), ...tsSessions.values()] as Array<{ busy?: number; busySince?: number }>) {
			if ((s.busy ?? 0) > 0 && typeof s.busySince === 'number') { const due = s.busySince + watchdogMs; if (soonest === undefined || due < soonest) soonest = due; }
		}
		if (soonest === undefined) return;
		watchdogTimer = setTimeout(() => {
			watchdogTimer = undefined;
			const now = Date.now();
			for (const [key, s] of [...sessions]) { if ((s.busy ?? 0) > 0 && typeof s.busySince === 'number' && now - s.busySince >= watchdogMs) { sessions.delete(key); s.dispose(); reapedStuck++; noteFailure(key); } }
			for (const [key, s] of [...tsSessions]) { const ts = s as unknown as { busy?: number; busySince?: number }; if ((ts.busy ?? 0) > 0 && typeof ts.busySince === 'number' && now - ts.busySince >= watchdogMs) { tsSessions.delete(key); s.dispose(); reapedStuck++; noteFailure(key); } }
			armWatchdog();
		}, Math.max(1, soonest - Date.now()));
		(watchdogTimer as unknown as { unref?: () => void }).unref?.();
	};
	/** AO-17 P2 batch 30: wrap one pool call so the watchdog can see a server left busy past watchdogMs. */
	const withBusy = async <T extends { busy?: number; busySince?: number }, R>(session: T, fn: () => Promise<R>): Promise<R> => {
		session.busy = (session.busy ?? 0) + 1;
		if (typeof session.busySince !== 'number') session.busySince = Date.now();
		armWatchdog();
		try { return await fn(); } finally { session.busy = Math.max(0, (session.busy ?? 1) - 1); if (session.busy === 0) session.busySince = undefined; }
	};

	/** AO-17 P2 batch 34: sync one document before a request (didOpen once, didChange on edits, bounded open-document set with didClose). */
	const syncDocument = (session: ActiveSession, uri: string, languageId: string, text: string, force = false): DshLshDocumentAction => {
		const prev = session.docs.get(uri);
		let action = nextDshLshDocumentAction(prev, text);
		if (action === 'none' && force) action = 'change';
		if (action === 'none') return action;
		const version = ++session.docVersion;
		session.docs.set(uri, { version, text });
		if (action === 'open') {
			session.notify('textDocument/didOpen', { textDocument: { uri, languageId, version, text } });
			while (session.docs.size > DSH_LSH_OPEN_DOC_LIMIT) {
				const oldest = session.docs.keys().next().value as string | undefined;
				if (oldest === undefined || oldest === uri) break;
				session.docs.delete(oldest);
				session.notify('textDocument/didClose', { textDocument: { uri: oldest } });
			}
			return action;
		}
		session.notify('textDocument/didChange', { textDocument: { uri, version }, contentChanges: [{ text }] });
		return action;
	};

	function start(workspace: string, server: DshLshServerResolution): ActiveSession {
		const env = options.env ?? { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
		const child = spawn(process.execPath, [server.script, ...(server.args ?? ['--stdio'])], { cwd: workspace, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
		const procLabel = 'lsh:' + server.languageId;
		try { options.onProcess?.({ kind: 'spawn', pid: child.pid, label: procLabel }); } catch { /* reporting must never break a spawn */ }
		let buffer = Buffer.alloc(0);
		let nextId = 1;
		const pending = new Map<number, (m: { result?: unknown; error?: { message?: string } }) => void>();
		const diag = new Map<string, unknown[]>();
		const waiters = new Map<string, ((published: boolean) => void)[]>();
		const docs = new Map<string, { version: number; text: string }>();
		const onData = (chunk: Buffer): void => {
			buffer = Buffer.concat([buffer, chunk]);
			for (;;) {
				const headerEnd = buffer.indexOf('\r\n\r\n');
				if (headerEnd < 0) return;
				const m = /content-length:\s*(\d+)/i.exec(buffer.subarray(0, headerEnd).toString('ascii'));
				if (m === null) { buffer = buffer.subarray(headerEnd + 4); continue; }
				const start = headerEnd + 4, length = Number(m[1]);
				if (buffer.length < start + length) return;
				const raw = buffer.subarray(start, start + length).toString('utf8');
				buffer = buffer.subarray(start + length);
				let msg: { id?: number; method?: string; result?: unknown; error?: { message?: string }; params?: { uri?: string; diagnostics?: Array<{ severity?: number; message?: string; range?: { start?: { line?: number; character?: number } } }> } };
				try { msg = JSON.parse(raw) } catch { continue }
				if (typeof msg.id === 'number' && (msg.result !== undefined || msg.error !== undefined)) { pending.get(msg.id)?.(msg); pending.delete(msg.id); continue; }
				if (typeof msg.id === 'number' && typeof msg.method === 'string') {
					// server→client request. `workspace/configuration` must answer one flat settings object per requested section (html server reads css/javascript/html/js-ts validation settings from it).
					if (msg.method === 'workspace/configuration') {
						const items = (msg.params as { items?: Array<{ section?: string }> } | undefined)?.items ?? [];
						// AO-17 P2 batch 37: the css server asks one section per language (css / scss / less) and validates nothing until that section says validate:true — reply for all three. Other sections stay null (server defaults; html/javascript non-null froze the html server's embedded validation — measured).
						const result = items.map((it) => { const sec = String(it.section ?? ''); return sec === 'css' || sec === 'scss' || sec === 'less' ? { validate: true } : null; });
						send({ jsonrpc: '2.0', id: msg.id, result });
						continue;
					}
					send({ jsonrpc: '2.0', id: msg.id, result: null });
					continue;
				}
				if (msg.method === 'textDocument/publishDiagnostics') {
					const uri = msg.params?.uri ?? '';
					const items = (msg.params?.diagnostics ?? []).map((d) => ({ severity: (d.severity ?? 1) === 1 ? 'error' : (d.severity === 2 ? 'warning' : 'info'), message: d.message ?? '', startLine: (d.range?.start?.line ?? 0) + 1, startColumn: (d.range?.start?.character ?? 0) + 1, endLine: (d.range?.start?.line ?? 0) + 1, endColumn: (d.range?.start?.character ?? 0) + 2, source: server.languageId, code: null }));
					diag.set(uri, items);
					const ws = waiters.get(uri);
					if (ws !== undefined) { for (const w of [...ws]) w(true); if ((waiters.get(uri) ?? []).length === 0) waiters.delete(uri); }
				}
			}
		};
		child.stdout.on('data', onData);
		const onExit = (): void => { try { options.onProcess?.({ kind: 'exit', pid: child.pid, label: procLabel }); } catch { /* ignore */ } if (session.alive && !session.failureNoted) { session.failureNoted = true; noteFailure(session.key); } session.alive = false; for (const [, fn] of pending) fn({ error: { message: 'language server exited' } }); pending.clear(); for (const list of [...waiters.values()]) for (const w of [...list]) w(false); waiters.clear(); docs.clear(); };
		child.on('exit', onExit);
		const dispose = (): void => { session.alive = false; try { options.onProcess?.({ kind: 'exit', pid: child.pid, label: procLabel }); } catch { /* ignore */ } try { child.kill(); } catch { /* ignore */ } for (const list of [...waiters.values()]) for (const w of [...list]) w(false); waiters.clear(); docs.clear(); child.stdout.off('data', onData); child.off('exit', onExit); };
		const send = (message: unknown): void => { if (session.alive) child.stdin.write(frame(message)); };
		const request = (method: string, params?: unknown, cancelAfterMs?: number): Promise<{ result?: unknown; error?: { message?: string } }> => new Promise((resolve) => {
			const id = nextId++;
			// AO-17 P2 batch 38 (plan 33 §7.3 超时/取消): a request that outlives cancelAfterMs is cancelled with LSP `$/cancelRequest` and its pending slot released, so a late reply cannot settle it.
			if (typeof cancelAfterMs === 'number' && cancelAfterMs > 0) {
				const timer = setTimeout(() => {
					if (!pending.delete(id)) return;
					notify('$/cancelRequest', { id });
					resolve({ error: { message: `request cancelled after ${cancelAfterMs}ms` } });
				}, cancelAfterMs);
				pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
			} else pending.set(id, resolve);
			send({ jsonrpc: '2.0', id, method, params });
		});
		const notify = (method: string, params?: unknown): void => send({ jsonrpc: '2.0', method, params });
		const session: ActiveSession = { key: workspace + '|' + server.languageId, lastUsedAt: Date.now(), docVersion: 0, failureNoted: false, child, request, notify, diag, waiters, docs, dispose, alive: true, busy: 0, pid: child.pid, starting: true };
		return session;
	}

	function evictLru(): void {
		while (sessions.size + tsSessions.size > maxServers) {
			let oldestKey: string | undefined; let oldest = Infinity; let fromTs = false;
			for (const [k, s] of sessions) { if (s.lastUsedAt < oldest) { oldest = s.lastUsedAt; oldestKey = k; fromTs = false; } }
			for (const [k, s] of tsSessions) { if (s.lastUsedAt < oldest) { oldest = s.lastUsedAt; oldestKey = k; fromTs = true; } }
			if (oldestKey === undefined) break;
			if (fromTs) { tsSessions.get(oldestKey)?.dispose(); tsSessions.delete(oldestKey); } else { sessions.get(oldestKey)?.dispose(); sessions.delete(oldestKey); }
		}
	}



	async function ensureSession(workspace: string, server: DshLshServerResolution): Promise<{ ok: true; session: ActiveSession } | { ok: false; error: string }> {
		const key = workspace + '|' + server.languageId;
		const existing = sessions.get(key);
		if (existing !== undefined && existing.alive) { existing.lastUsedAt = Date.now(); armIdle(); return { ok: true, session: existing }; }
		const backoff = failures.get(key);
		if (backoff !== undefined && Date.now() < backoff.until) return { ok: false, error: `language server for ${server.languageId} is backing off after ${backoff.attempts} failure(s); retry in ${backoff.until - Date.now()}ms` };
		const fresh = start(workspace, server);
		sessions.set(key, fresh);
		const init: { result?: unknown; error?: { message?: string } } = await fresh.request('initialize', { processId: process.pid, rootUri: 'file:///' + workspace.replace(/\\/g, '/').replace(/^\/+/, ''), capabilities: { workspace: { configuration: true }, textDocument: { publishDiagnostics: {}, formatting: {} } } }, startupTimeoutMs); // AO-17 P2 batch 38: timeout cancels with $/cancelRequest
		if (init.error !== undefined) { sessions.delete(key); fresh.dispose(); if (!fresh.failureNoted) { fresh.failureNoted = true; noteFailure(key); } return { ok: false, error: `language server initialize failed: ${init.error.message ?? 'unknown'}` }; }
		failures.delete(key);
		fresh.starting = false;
		fresh.notify('initialized', {});
		evictLru();
		armIdle();
		return { ok: true, session: fresh };
	}


	function startTs(workspace: string, server: DshLshServerResolution): TsSession {
		const env = options.env ?? { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
		const child = spawn(process.execPath, [server.script, ...(server.args ?? [])], { cwd: workspace, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
		const procLabel = 'lsh:' + server.languageId;
		try { options.onProcess?.({ kind: 'spawn', pid: child.pid, label: procLabel }); } catch { /* reporting must never break a spawn */ }
		let buffer = Buffer.alloc(0);
		let seq = 1;
		let alive = true;
		const batches = new Map<number, { key: string; items: unknown[]; done: (items: unknown[]) => void; fail: (error: string) => void }>();
		/** AO-17 P2: tsserver request responses (e.g. format-full) keyed by request seq. */
		const responses = new Map<number, (msg: { success?: boolean; message?: string; body?: unknown }) => void>();
		const onData = (chunk: Buffer): void => {
			buffer = Buffer.concat([buffer, chunk]);
			for (;;) {
				const headerEnd = buffer.indexOf('\r\n\r\n');
				if (headerEnd < 0) break;
				const m = /content-length:\s*(\d+)/i.exec(buffer.subarray(0, headerEnd).toString('ascii'));
				if (m === null) { buffer = buffer.subarray(headerEnd + 4); continue; }
				const start = headerEnd + 4, length = Number(m[1]);
				if (buffer.length < start + length) break;
				const raw = buffer.subarray(start, start + length).toString('utf8');
				buffer = buffer.subarray(start + length);
				let ev: { type?: string; event?: string; body?: { file?: string; request_seq?: number; diagnostics?: Array<{ start?: { line?: number; offset?: number }; end?: { line?: number; offset?: number }; text?: string; code?: number; category?: string }> } };
				try { ev = JSON.parse(raw); } catch { continue; }
				if (ev.type === 'event' && (ev.event === 'semanticDiag' || ev.event === 'syntaxDiag' || ev.event === 'suggestionDiag')) {
					const body = ev.body;
					if (body === undefined || typeof body.file !== 'string' || !Array.isArray(body.diagnostics)) continue;
					const fileKey = body.file.replace(/\\/g, '/').toLowerCase();
					for (const b of batches.values()) {
						if (b.key !== fileKey) continue;
						for (const d of body.diagnostics) b.items.push({ severity: categorySeverity(d.category), message: d.text ?? '', startLine: d.start?.line ?? 1, startColumn: d.start?.offset ?? 1, endLine: d.end?.line ?? d.start?.line ?? 1, endColumn: d.end?.offset ?? (d.start?.offset ?? 1) + 1, source: server.languageId, code: typeof d.code === 'number' ? String(d.code) : null });
					}
					continue;
				}
				if (ev.type === 'response') {
					const rseq = (ev as unknown as { request_seq?: number }).request_seq;
					const waiter = typeof rseq === 'number' ? responses.get(rseq) : undefined;
					if (waiter !== undefined) { responses.delete(rseq as number); waiter(ev as unknown as { success?: boolean; message?: string; body?: unknown }); }
					continue;
				}
				if (ev.type === 'event' && ev.event === 'requestCompleted' && typeof ev.body?.request_seq === 'number') {
					const b = batches.get(ev.body.request_seq);
					if (b !== undefined) { batches.delete(ev.body.request_seq); b.done(b.items); }
				}
			}
		};
		child.stdout.on('data', onData);
		child.on('exit', () => { try { options.onProcess?.({ kind: 'exit', pid: child.pid, label: procLabel }); } catch { /* ignore */ } alive = false; for (const b of batches.values()) b.fail('tsserver exited'); batches.clear(); for (const r of responses.values()) r({ success: false, message: 'tsserver exited' }); responses.clear(); });
		const write = (command: string, argsObj: unknown): void => { try { child.stdin.write(JSON.stringify({ seq: seq++, type: 'request', command, arguments: argsObj }) + '\n'); } catch { /* ignore */ } };
		const dispose = (): void => { alive = false; try { options.onProcess?.({ kind: 'exit', pid: child.pid, label: procLabel }); } catch { /* ignore */ } write('exit', {}); try { child.kill(); } catch { /* ignore */ } child.stdout.off('data', onData); };
		const diag = new Map<string, unknown[]>();
		const diagnostics = (full: string, text: string, scriptKind: string, timeoutMs: number): Promise<{ ok: true; items: unknown[] } | { ok: false; error: string }> => new Promise((resolve) => {
			if (!alive) { resolve({ ok: false, error: 'tsserver exited' }); return; }
			write('open', { file: full, fileContent: text, scriptKindName: scriptKind });
			const gseq = seq++;
			const timer = setTimeout(() => { if (batches.delete(gseq)) resolve({ ok: false, error: `tsserver timed out after ${timeoutMs}ms` }); }, Math.max(500, timeoutMs));
			batches.set(gseq, { key: full.toLowerCase(), items: [], done: (items) => { clearTimeout(timer); resolve({ ok: true, items }); }, fail: (error) => { clearTimeout(timer); resolve({ ok: false, error }); } });
			try { child.stdin.write(JSON.stringify({ seq: gseq, type: 'request', command: 'geterr', arguments: { delay: 0, files: [full] } }) + '\n'); } catch (e) { if (batches.delete(gseq)) { clearTimeout(timer); resolve({ ok: false, error: `tsserver failed: ${e instanceof Error ? e.message : String(e)}` }); } }
		});
		const format = (full: string, text: string, scriptKind: string, timeoutMs: number): Promise<{ ok: true; text: string } | { ok: false; error: string }> => new Promise((resolve) => {
			if (!alive) { resolve({ ok: false, error: 'tsserver exited' }); return; }
			write('open', { file: full, fileContent: text, scriptKindName: scriptKind });
			const rseq = seq++;
			const timer = setTimeout(() => { if (responses.delete(rseq)) resolve({ ok: false, error: 'tsserver timed out after ' + timeoutMs + 'ms' }); }, Math.max(500, timeoutMs));
			responses.set(rseq, (msg) => {
				clearTimeout(timer);
				if (msg.success !== true) { resolve({ ok: false, error: msg.message ?? 'tsserver format failed' }); return; }
				const edits = Array.isArray(msg.body) ? (msg.body as Array<{ span?: { start?: number; length?: number }; newText?: string }>) : [];
				const sorted = edits.filter((e) => e.span !== undefined && typeof e.span.start === 'number' && typeof e.span.length === 'number' && typeof e.newText === 'string').sort((a, b) => (b.span!.start! - a.span!.start!));
				let out = text; for (const e of sorted) { out = out.slice(0, e.span!.start!) + e.newText + out.slice(e.span!.start! + e.span!.length!); }
				resolve({ ok: true, text: out });
			});
			try { child.stdin.write(JSON.stringify({ seq: rseq, type: 'request', command: 'format-full', arguments: { file: full } }) + String.fromCharCode(10)); } catch (e) { if (responses.delete(rseq)) { clearTimeout(timer); resolve({ ok: false, error: 'tsserver failed: ' + (e instanceof Error ? e.message : String(e)) }); } }
		});
		return { key: workspace + '|' + server.languageId, lastUsedAt: Date.now(), get alive() { return alive; }, busy: 0, pid: child.pid, starting: false, diag, dispose, diagnostics, format };
	}

	async function ensureTsSession(workspace: string, server: DshLshServerResolution): Promise<{ ok: true; session: TsSession } | { ok: false; error: string }> {
		const key = workspace + '|' + server.languageId;
		const existing = tsSessions.get(key);
		if (existing !== undefined && existing.alive) { existing.lastUsedAt = Date.now(); armIdle(); return { ok: true, session: existing }; }
		const backoff = failures.get(key);
		if (backoff !== undefined && Date.now() < backoff.until) return { ok: false, error: `language server for ${server.languageId} is backing off after ${backoff.attempts} failure(s); retry in ${backoff.until - Date.now()}ms` };
		const fresh = startTs(workspace, server);
		tsSessions.set(key, fresh);
		failures.delete(key);
		evictLru();
		armIdle();
		return { ok: true, session: fresh };
	}


	return {
		async diagnostics(workspace: string, path: string, text: string, timeoutMs: number) {
			if (disposed) return { ok: false, error: 'language service host is disposed' };
			try {
				const server = options.resolveServer(path, workspace);
				if (server === undefined) return { ok: false, error: `no-language-service: no language server for ${path}` };
				if (server.protocol === 'tsserver') {
					const ensuredTs = await ensureTsSession(workspace, server);
					if (!ensuredTs.ok) return ensuredTs;
					ensuredTs.session.lastUsedAt = Date.now();
					return await withBusy(ensuredTs.session, async () => {
						// AO-17 P2 batch 44 (plan 33 §7.3 workspace scope): tsserver sessions keep the same diagnostics cache as LSP sessions, so cachedDiagnostics(workspace) also covers TS/JS.
						const tsUri = fileUri(workspace, path);
						ensuredTs.session.diag.delete(tsUri);
						const res = await ensuredTs.session.diagnostics(tsFullPath(workspace, path), text, scriptKindOf(path), timeoutMs);
						if (res.ok) ensuredTs.session.diag.set(tsUri, res.items);
						return res;
					});
				}
				const ensured = await ensureSession(workspace, server);
				if (!ensured.ok) return ensured;
				const session = ensured.session;
				session.lastUsedAt = Date.now();
				return await withBusy(session, async () => {
				const uri = fileUri(workspace, path);
				// AO-17 P2 batch 34: document sync per plan 33 §7.3 — didOpen once, didChange for later edits (full text).
				let docAction = syncDocument(session, uri, server.languageId, text);
				if (docAction === 'none' && session.diag.has(uri)) return { ok: true, items: session.diag.get(uri) ?? [] };
				if (docAction === 'none') docAction = syncDocument(session, uri, server.languageId, text, true);
				// AO-17 P2 batch 27: drop the previous version's diagnostics so a stale publish can never masquerade as the new result.
				session.diag.delete(uri);
				const waited = await awaitDiagnosticsPublish(session.waiters, uri, Math.min(timeoutMs, diagnosticMaxMs), diagnosticQuietMs);
				if (waited === 'timeout') return { ok: false, error: `language server timed out after ${Math.max(200, timeoutMs)}ms waiting for diagnostics of ${path}` };
				if (waited === 'closed') return { ok: false, error: 'language server exited before publishing diagnostics' };
				return { ok: true, items: session.diag.get(uri) ?? [] };
				});
			} catch (error) { return { ok: false, error: `language server failed: ${error instanceof Error ? error.message : String(error)}` }; }
		},
		async format(workspace: string, path: string, text: string, timeoutMs: number) {
			if (disposed) return { ok: false, error: 'language service host is disposed' };
			try {
				const server = options.resolveServer(path, workspace);
				if (server === undefined) return { ok: false, error: `no-language-service: no language server for ${path}` };
				if (server.protocol === 'tsserver') { const ensuredTs = await ensureTsSession(workspace, server); if (!ensuredTs.ok) return ensuredTs; ensuredTs.session.lastUsedAt = Date.now(); return await withBusy(ensuredTs.session, () => ensuredTs.session.format(tsFullPath(workspace, path), text, scriptKindOf(path), timeoutMs)); }
				const ensured = await ensureSession(workspace, server);
				if (!ensured.ok) return ensured;
				const session = ensured.session;
				session.lastUsedAt = Date.now();
				return await withBusy(session, async () => {
				const uri = fileUri(workspace, path);
				syncDocument(session, uri, server.languageId, text);
				// AO-17 P2 batch 38: a formatting request that outlives timeoutMs is cancelled with LSP $/cancelRequest (plan 33 §7.3) before the typed error is returned.
				const res: { result?: unknown; error?: { message?: string } } = await session.request('textDocument/formatting', { textDocument: { uri }, options: { tabSize: 2, insertSpaces: true } }, timeoutMs);
				if (res.error !== undefined) return { ok: false, error: `language server format failed: ${res.error.message ?? 'unknown'}` };
				const edits = (res.result as Array<{ range: { start: { line: number; character: number }; end: { line: number; character: number } }; newText: string }> | null | undefined) ?? null;
				if (edits === null || edits.length === 0) return { ok: true, text: null };
				let out = text;
				const lineStarts = [0]; for (let i = 0; i < out.length; i++) if (out[i] === '\n') lineStarts.push(i + 1);
				const off = (line: number, ch: number): number => (lineStarts[line] ?? out.length) + ch;
				for (const e of [...edits].sort((a, b) => off(b.range.start.line, b.range.start.character) - off(a.range.start.line, a.range.start.character))) {
					out = out.slice(0, off(e.range.start.line, e.range.start.character)) + e.newText + out.slice(off(e.range.end.line, e.range.end.character));
				}
				return { ok: true, text: out };
				});
			} catch (error) { return { ok: false, error: `language server failed: ${error instanceof Error ? error.message : String(error)}` }; }
		},
		reconfigure(patch: { idleMs?: number; maxServers?: number; startupTimeoutMs?: number; watchdogMs?: number; diagnosticQuietMs?: number; diagnosticMaxMs?: number }): { ok: boolean; error?: string } {
			try {
				const p = (patch ?? {}) as Record<string, unknown>;
				const next: Record<string, number> = {};
				for (const key of ['idleMs', 'maxServers', 'startupTimeoutMs', 'watchdogMs', 'diagnosticQuietMs', 'diagnosticMaxMs'] as const) {
					const v = p[key];
					if (v === undefined) continue;
				if (v === null) { next[key] = key === 'idleMs' ? 10 * 60 * 1000 : key === 'maxServers' ? 2 : key === 'startupTimeoutMs' ? 10000 : key === 'watchdogMs' ? 60000 : key === 'diagnosticQuietMs' ? DSH_LSH_DIAG_QUIET_MS : 2500; continue; }
					if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return { ok: false, error: `${key} must be a positive finite number` };
					next[key] = Math.floor(v);
				}
				if (next.idleMs !== undefined) { idleMs = next.idleMs; armIdle(); }
				if (next.maxServers !== undefined) { maxServers = next.maxServers; evictLru(); }
				if (next.startupTimeoutMs !== undefined) startupTimeoutMs = next.startupTimeoutMs;
				if (next.watchdogMs !== undefined) { watchdogMs = next.watchdogMs; clearWatchdog(); armWatchdog(); }
				if (next.diagnosticQuietMs !== undefined) diagnosticQuietMs = next.diagnosticQuietMs;
				if (next.diagnosticMaxMs !== undefined) diagnosticMaxMs = next.diagnosticMaxMs;
				return { ok: true };
			} catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
		},
		cachedDiagnostics(workspace: string) {
			if (disposed) return { ok: false, error: 'language service host is disposed' };
			const ws = workspace.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
			const out: unknown[] = [];
			// AO-17 P2 batch 44: TS/JS tsserver sessions keep the same per-URI cache, so the workspace scope covers them too.
			for (const session of [...sessions.values(), ...tsSessions.values()]) {
				for (const [uri, items] of session.diag) {
					if (!uri.startsWith('file:///')) continue;
					const full = uri.slice('file:///'.length);
					if (!full.toLowerCase().startsWith(ws + '/')) continue;
					const rel = full.slice(ws.length + 1);
					for (const it of items as Array<Record<string, unknown>>) out.push({ path: rel, ...it });
				}
			}
			return { ok: true, items: out };
		},
		notifyWatchedFiles(workspace: string, changes: Array<{ readonly uri: string; readonly type: 1 | 2 | 3 }>): number {
			if (disposed) return 0;
			const ws = workspace.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
			let notified = 0;
			for (const session of sessions.values()) {
				const sep = session.key.lastIndexOf('|'); const key = (sep >= 0 ? session.key.slice(0, sep) : session.key).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
				if (key !== ws || !session.alive) continue;
				session.notify('workspace/didChangeWatchedFiles', { changes });
				notified++;
				for (const c of changes) if (c.type !== 1) session.diag.delete(c.uri);
			}
			// AO-17 P2 batch 44: tsserver has no watched-files notification, but its diagnostics cache is dropped the same way for changed/deleted files.
			for (const session of tsSessions.values()) {
				const sep = session.key.lastIndexOf('|'); const key = (sep >= 0 ? session.key.slice(0, sep) : session.key).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
				if (key !== ws) continue;
				for (const c of changes) if (c.type !== 1) session.diag.delete(c.uri);
			}
			return notified;
		},
		// --- AO-17 P2 batch 42: plan 33 §8.3 lsh/status() + graceful lsh/shutdown() ---
		status() {
			type RowIn = { readonly alive?: boolean; busy?: number; starting?: boolean; lastUsedAt: number; child?: { readonly pid?: number }; readonly pid?: number };
			const toRow = (key: string, sess: RowIn) => {
				const sep = key.lastIndexOf('|');
				const workspaceRoot = sep >= 0 ? key.slice(0, sep) : key;
				const languageId = sep >= 0 ? key.slice(sep + 1) : '';
				const pid = typeof sess.pid === 'number' ? sess.pid : typeof sess.child?.pid === 'number' ? sess.child.pid : null;
				const state: 'starting' | 'idle' | 'busy' | 'exited' = sess.alive === false ? 'exited' : (sess.busy ?? 0) > 0 ? 'busy' : sess.starting === true ? 'starting' : 'idle';
				return { workspaceRoot, languageId, pid, state, lastUsedAt: sess.lastUsedAt };
			};
			const servers = [
				...[...sessions.entries()].map(([key, sess]) => toRow(key, sess as unknown as RowIn)),
				...[...tsSessions.entries()].map(([key, sess]) => toRow(key, sess as unknown as RowIn)),
			];
			const lru = [...servers].sort((a, b) => a.lastUsedAt - b.lastUsedAt).map((r) => ({ workspaceRoot: r.workspaceRoot, languageId: r.languageId }));
			return { servers, lru };
		},
		async shutdown(graceMs = 1000): Promise<void> {
			disposed = true; clearIdle(); clearWatchdog();
			const lsp = [...sessions.values()]; const ts = [...tsSessions.values()]; sessions.clear(); tsSessions.clear();
			const grace = typeof graceMs === 'number' && graceMs > 0 ? graceMs : 1000;
			await Promise.all(lsp.map(async (session) => {
				try {
					if (session.alive) {
						await session.request('shutdown', undefined, grace);
						try { session.notify('exit', undefined); } catch { /* ignore */ }
						// Give the server a bounded moment to honour the exit notification before the child is killed (otherwise the write can be lost).
						await new Promise<void>((resolve) => {
							if (session.child.exitCode !== null || session.child.killed) { resolve(); return; }
							const t = setTimeout(() => resolve(), Math.max(1, Math.min(grace, 300)));
							session.child.once('exit', () => { clearTimeout(t); resolve(); });
						});
					}
				} catch { /* ignore */ } finally { try { session.dispose(); } catch { /* ignore */ } }
			}));
			for (const session of ts) { try { session.dispose(); } catch { /* ignore */ } }
		},
		stats() { return { sessions: sessions.size, tsSessions: tsSessions.size, idleMs, maxServers, startupTimeoutMs, watchdogMs, diagnosticQuietMs, diagnosticMaxMs, reapedStuck }; },
		dispose(): void { disposed = true; clearIdle(); clearWatchdog(); for (const s of sessions.values()) s.dispose(); sessions.clear(); for (const s of tsSessions.values()) s.dispose(); tsSessions.clear(); },
	};
}
