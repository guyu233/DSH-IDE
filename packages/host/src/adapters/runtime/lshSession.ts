/**
 * AO-17 P2 (LSH) — one language server over stdio, LSP JSON-RPC with Content-Length framing.
 *
 * Spawned lazily (windowless only; the renderer path owns language services while a window exists).
 * The pool bounds server count and idle reaps servers; this module owns ONE server session.
 */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createLspFrameParser, encodeLspMessage, type LspMessage } from '../../kernel/lsh/lspFrames.ts';

export interface DshLshServerSpec {
	/** Path to the server entry (js) or command. */
	readonly command: string;
	readonly args: readonly string[];
	/** Workspace root (fsPath). */
	readonly workspace: string;
	/** Language id for didOpen (json/css/html/typescript/javascript). */
	readonly languageId: string;
	readonly cwd?: string;
	readonly env?: NodeJS.ProcessEnv;
}

export interface DshLshDiagnostic {
	readonly severity: number;
	readonly message: string;
	readonly line: number;
	readonly column: number;
}

export interface DshLshSession {
	/** Send didOpen, wait until publishDiagnostics for this uri (quiet period) or timeout; return normalized diagnostics. */
	diagnostics(uri: string, text: string, timeoutMs: number): Promise<DshLshDiagnostic[]>;
	/** Send textDocument/formatting; return the edited text (or null when the server has no edits). */
	format(uri: string, text: string, timeoutMs: number): Promise<string | null>;
	/** Graceful shutdown: request shutdown, exit notification, then kill after a short grace. */
	dispose(): Promise<void>;
	readonly alive: boolean;
}

export function createDshLshSession(spec: DshLshServerSpec): Promise<DshLshSession> {
	const child: ChildProcessWithoutNullStreams = spawn(spec.command, spec.args as string[], { cwd: spec.cwd ?? spec.workspace, env: spec.env ?? process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
	let nextId = 1;
	let alive = true;
	let stderrTail = '';
	const pending = new Map<number, { resolve: (m: LspMessage) => void; reject: (e: Error) => void }>();
	const diag = new Map<string, DshLshDiagnostic[]>();
	const diagWaiters = new Map<string, (() => void)[]>();
	let stderrText = '';

	const parser = createLspFrameParser((message: LspMessage) => {
		if (typeof message.id === 'number' && (message.result !== undefined || message.error !== undefined)) {
			const entry = pending.get(message.id);
			if (entry !== undefined) { pending.delete(message.id); entry.resolve(message); }
			return;
		}
		if (message.method === 'textDocument/publishDiagnostics') {
			const params = message.params as { uri?: string; diagnostics?: Array<{ severity?: number; message?: string; range?: { start?: { line?: number; character?: number } } }> } | undefined;
			const uri = params?.uri ?? '';
			const items = (params?.diagnostics ?? []).map((d) => ({ severity: d.severity ?? 1, message: d.message ?? '', line: d.range?.start?.line ?? 0, column: d.range?.start?.character ?? 0 }));
			diag.set(uri, items);
			for (const w of diagWaiters.get(uri) ?? []) w();
			diagWaiters.delete(uri);
		}
	});
	const onStdout = (chunk: Buffer): void => parser.push(chunk);
	const onStderr = (chunk: Buffer): void => { stderrTail = (stderrTail + chunk.toString('utf8')).slice(-1000); };
	const timers = new Set<ReturnType<typeof setTimeout>>();
	const release = (): void => { for (const t of timers) clearTimeout(t); timers.clear(); child.stdout.off('data', onStdout); child.stderr.off('data', onStderr); child.off('exit', onExit); };
	child.stdout.on('data', onStdout);
	child.stderr.on('data', onStderr);
	const onExit = (): void => { alive = false; for (const [, entry] of pending) entry.reject(/* plain-error: language server process failure is reported upstream verbatim */ new Error(`language server exited: ${stderrTail.trim().slice(0, 200)}`)); pending.clear(); release(); };
	child.on('exit', onExit);

	const request = (method: string, params?: unknown): Promise<LspMessage> => new Promise((resolve, reject) => {
		if (!alive) { reject(/* plain-error: local session invariant (server exited) */ new Error(`language server not running (${method})`)); return; }
		const id = nextId++;
		pending.set(id, { resolve, reject });
		child.stdin.write(encodeLspMessage({ jsonrpc: '2.0', id, method, params }));
	});
	const notify = (method: string, params?: unknown): void => { child.stdin.write(encodeLspMessage({ jsonrpc: '2.0', method, params })); };
	const withTimeout = <T>(p: Promise<T>, ms: number, what: string): Promise<T> => Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(/* plain-error: local timeout message */ new Error(`${what} timed out after ${ms}ms`)), ms))]);

	return withTimeout((async () => {
		const rootUri = 'file:///' + spec.workspace.replace(/\\/g, '/').replace(/^\/+/, '');
		await request('initialize', { processId: process.pid, rootUri, capabilities: { textDocument: { publishDiagnostics: {}, formatting: {} } }, workspaceFolders: [{ uri: rootUri, name: 'workspace' }] });
		notify('initialized', {});
		return {
			get alive() { return alive; },
			async diagnostics(uri: string, text: string, timeoutMs: number): Promise<DshLshDiagnostic[]> {
				const opened = new Promise<void>((resolve) => { const list = diagWaiters.get(uri) ?? []; list.push(resolve); diagWaiters.set(uri, list); });
				notify('textDocument/didOpen', { textDocument: { uri, languageId: spec.languageId, version: 1, text } });
				await withTimeout(Promise.race([opened, new Promise<void>((r) => setTimeout(r, timeoutMs))]), timeoutMs + 50, 'didOpen');
				return diag.get(uri) ?? [];
			},
			async format(uri: string, text: string, timeoutMs: number): Promise<string | null> {
				notify('textDocument/didOpen', { textDocument: { uri, languageId: spec.languageId, version: 1, text } });
				const res = await withTimeout(request('textDocument/formatting', { textDocument: { uri }, options: { tabSize: 2, insertSpaces: true } }), timeoutMs, 'formatting');
				const edits = (res.result as Array<{ range: { start: { line: number; character: number }; end: { line: number; character: number } }; newText: string }> | null | undefined) ?? null;
				if (edits === null || edits.length === 0) return null;
				let out = text;
				const lineStarts = [0]; for (let i = 0; i < out.length; i++) if (out[i] === '\n') lineStarts.push(i + 1);
				const offset = (line: number, character: number): number => (lineStarts[line] ?? out.length) + character;
				for (const edit of [...edits].sort((a, b) => offset(b.range.start.line, b.range.start.character) - offset(a.range.start.line, a.range.start.character))) {
					out = out.slice(0, offset(edit.range.start.line, edit.range.start.character)) + edit.newText + out.slice(offset(edit.range.end.line, edit.range.end.character));
				}
				return out;
			},
			async dispose(): Promise<void> {
				try { if (alive) await withTimeout(request('shutdown', null), 1500, 'shutdown'); if (alive) notify('exit'); } catch { /* ignore */ }
				const killer = setTimeout(() => { if (alive) child.kill(); release(); }, 500); timers.add(killer); (killer as { unref?: () => void }).unref?.();
			},
		};
	})(), 10_000, 'LSH initialize');
}
