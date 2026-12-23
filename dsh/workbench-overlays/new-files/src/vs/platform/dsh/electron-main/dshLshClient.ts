/*--------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * AO-17 P2 (LSH) — IDE-main half of the language-service host wiring.
 *
 * Windowless `ide.diagnostics` / `ide.format` jobs reach the headless executor with an `lsh` port.
 * This module spawns one bundled JSON language server on demand over stdio (LSP framing) and
 * answers the two calls. The server script is resolved by the caller from the app root, so the
 * same code works from the staged tree and from the installed runtime.
 *
 * Servers run with ELECTRON_RUN_AS_NODE=1 (plain node semantics, no window).
 */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';

export interface DshLshServerResolution { readonly script: string; readonly languageId: string; readonly args?: readonly string[] }

export interface DshLshHostOptions {
	/** Resolve the language server for a workspace-relative file path; undefined → no-language-service. */
	resolveServer: (path: string) => DshLshServerResolution | undefined;
	/** Spawn environment (defaults to process.env plus ELECTRON_RUN_AS_NODE). */
	env?: NodeJS.ProcessEnv;
	/** Idle time before the server is reaped (default 10 min). */
	idleMs?: number;
}

export interface DshLshHostPort {
	diagnostics(workspace: string, path: string, text: string, timeoutMs: number): Promise<{ ok: true; items: unknown[] } | { ok: false; error: string }>;
	format(workspace: string, path: string, text: string, timeoutMs: number): Promise<{ ok: true; text: string | null } | { ok: false; error: string }>;
	dispose(): void;
}

interface ActiveSession { readonly key: string; readonly child: ChildProcessWithoutNullStreams; readonly send: (message: unknown) => void; readonly request: (method: string, params?: unknown) => Promise<{ result?: unknown; error?: { message?: string } }>; readonly notify: (method: string, params?: unknown) => void; readonly diag: Map<string, unknown[]>; readonly waiters: Map<string, (() => void)[]>; readonly dispose: () => void }

function frame(message: unknown): Buffer {
	const body = Buffer.from(JSON.stringify(message), 'utf8');
	return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

function fileUri(workspace: string, path: string): string {
	const full = (workspace.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + path.replace(/\\/g, '/').replace(/^\.\//, '')).replace(/^\/+/, '');
	return 'file:///' + full;
}

export function createDshLshHost(options: DshLshHostOptions): DshLshHostPort {
	const idleMs = typeof options.idleMs === 'number' && options.idleMs > 0 ? options.idleMs : 10 * 60 * 1000;
	let session: ActiveSession | undefined;
	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	const clearIdle = (): void => { if (idleTimer !== undefined) { clearTimeout(idleTimer); idleTimer = undefined; } };
	const armIdle = (): void => { clearIdle(); idleTimer = setTimeout(() => { idleTimer = undefined; const s = session; session = undefined; s?.dispose(); }, idleMs); (idleTimer as unknown as { unref?: () => void }).unref?.(); };

	function start(workspace: string, server: DshLshServerResolution): ActiveSession {
		const env = options.env ?? { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
		const child = spawn(process.execPath, [server.script, ...(server.args ?? ['--stdio'])], { cwd: workspace, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
		let buffer = Buffer.alloc(0);
		let nextId = 1;
		let alive = true;
		const pending = new Map<number, (m: { result?: unknown; error?: { message?: string } }) => void>();
		const diag = new Map<string, unknown[]>();
		const waiters = new Map<string, (() => void)[]>();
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
				if (msg.method === 'textDocument/publishDiagnostics') {
					const uri = msg.params?.uri ?? '';
					const items = (msg.params?.diagnostics ?? []).map((d) => ({ severity: (d.severity ?? 1) === 1 ? 'error' : (d.severity === 2 ? 'warning' : 'info'), message: d.message ?? '', startLine: (d.range?.start?.line ?? 0) + 1, startColumn: (d.range?.start?.character ?? 0) + 1, endLine: (d.range?.start?.line ?? 0) + 1, endColumn: (d.range?.start?.character ?? 0) + 2, source: 'json', code: null }));
					diag.set(uri, items);
					for (const w of waiters.get(uri) ?? []) w();
					waiters.delete(uri);
				}
			}
		};
		child.stdout.on('data', onData);
		child.on('exit', () => { alive = false; for (const [, fn] of pending) fn({ error: { message: 'language server exited' } }); pending.clear(); });
		const dispose = (): void => { if (alive) { try { child.kill(); } catch { /* ignore */ } } alive = false; child.stdout.off('data', onData); };
		const send = (message: unknown): void => { if (alive) child.stdin.write(frame(message)); };
		const request = (method: string, params?: unknown): Promise<{ result?: unknown; error?: { message?: string } }> => new Promise((resolve) => { const id = nextId++; pending.set(id, resolve); send({ jsonrpc: '2.0', id, method, params }); });
		const notify = (method: string, params?: unknown): void => send({ jsonrpc: '2.0', method, params });
		return { key: workspace + '|' + server.languageId, child, send, request, notify, diag, waiters, dispose };
	}

	return {
		async diagnostics(workspace: string, path: string, text: string, timeoutMs: number) {
			try {
				const server = options.resolveServer(path);
				if (server === undefined) return { ok: false, error: `no-language-service: no language server for ${path}` };
				if (session === undefined) {
					session = start(workspace, server);
					const init = await Promise.race([session.request('initialize', { processId: process.pid, rootUri: 'file:///' + workspace.replace(/\\/g, '/').replace(/^\/+/, ''), capabilities: { textDocument: { publishDiagnostics: {}, formatting: {} } } }), new Promise<{ error?: { message?: string } }>((r) => setTimeout(() => r({ error: { message: 'initialize timeout' } }), 10000))]);
					if (init.error !== undefined) { session.dispose(); session = undefined; return { ok: false, error: `language server initialize failed: ${init.error.message ?? 'unknown'}` }; }
					session.notify('initialized', {});
				}
				armIdle();
				const uri = fileUri(workspace, path);
				session.notify('textDocument/didOpen', { textDocument: { uri, languageId: server.languageId, version: 1, text } });
				await Promise.race([new Promise<void>((r) => { const l = session!.waiters.get(uri) ?? []; l.push(r); session!.waiters.set(uri, l); }), new Promise<void>((r) => setTimeout(r, Math.max(200, timeoutMs)))]);
				return { ok: true, items: session.diag.get(uri) ?? [] };
			} catch (error) { return { ok: false, error: `language server failed: ${error instanceof Error ? error.message : String(error)}` }; }
		},
		async format(workspace: string, path: string, text: string, timeoutMs: number) {
			try {
				const server = options.resolveServer(path);
				if (server === undefined) return { ok: false, error: `no-language-service: no language server for ${path}` };
				if (session === undefined) return { ok: false, error: 'language server not started; run diagnostics first' };
				armIdle();
				const uri = fileUri(workspace, path);
				session.notify('textDocument/didOpen', { textDocument: { uri, languageId: server.languageId, version: 2, text } });
				const res: { result?: unknown; error?: { message?: string } } = await Promise.race([session.request('textDocument/formatting', { textDocument: { uri }, options: { tabSize: 2, insertSpaces: true } }), new Promise<{ result?: unknown; error?: { message?: string } }>((r) => setTimeout(() => r({ error: { message: 'formatting timeout' } }), timeoutMs))]);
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
			} catch (error) { return { ok: false, error: `language server failed: ${error instanceof Error ? error.message : String(error)}` }; }
		},
		dispose(): void { clearIdle(); session?.dispose(); session = undefined; },
	};
}
