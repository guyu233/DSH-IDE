/*--------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * AO-17 P1 (model B) — headless capability executor, first batch.
 *
 * The IDE main process is the single inbox consumer; when `decideDshDispatch` answers
 * `{kind:'headless'}` (required:'headless'), the dispatcher hands the job here instead of a
 * renderer window. This module is pure: all I/O comes through injected ports so offline probes
 * drive it without Electron or git.
 *
 * Implemented capabilities (read-only):
 *  - `ide.scmStatus`: one git work-tree status summary (porcelain v1) for the job workspace.
 *  - `ide.buffers`: no renderer model store exists windowless; answers the empty snapshot and
 *    marks it `stale: true` (plan 33 §6.3).
 *  - `ide.searchView`: no open search view exists windowless; answers the closed-view shape.
 *  - `ide.statPath`: AO-17 P1 batch 16 — stat a workspace path (workspace boundary + `.dshignore`).
 */

export interface DshHeadlessRunResult {
	readonly stdout: string;
	readonly stderr?: string;
	readonly code?: number;
}

export interface DshHeadlessPorts {
	/** Run `git` in `cwd` with `args`. Reject or resolve with non-zero code when git is unavailable. */
	runGit: (args: string[], cwd: string) => Promise<DshHeadlessRunResult>;
	/** AO-17 P1: run ripgrep (`rg`) with a search query for a windowless `ide.searchView`. Optional: without it the closed-view shape is answered. */
	runRg?: (args: string[], cwd: string) => Promise<DshHeadlessRunResult>;

	/** AO-17 P2: language-service host (LSH) port used only windowless; absent when LSH is unavailable. */
	lsh?: {
		/** Diagnostics for one workspace-relative path; `items` already normalized to the renderer shape. */
		diagnostics: (workspace: string, path: string, text: string, timeoutMs: number) => Promise<{ ok: true; items: unknown[] } | { ok: false; error: string }>;
		/** Format one workspace-relative path with the language server; returns the formatted text (null = no edits). */
		format: (workspace: string, path: string, text: string, timeoutMs: number) => Promise<{ ok: true; text: string | null } | { ok: false; error: string }>;
		/** AO-17 P2 batch 35: diagnostics already published for this workspace (plan 33 §7.3 workspace scope — cache only, no scan). */
		cachedDiagnostics?: (workspace: string) => { ok: true; items: unknown[] } | { ok: false; error: string };
		/** AO-17 P2 batch 41: forward workspace/didChangeWatchedFiles to this workspace's live LSP sessions after a format write (plan 33 §7.3). */
		notifyWatchedFiles?: (workspace: string, changes: Array<{ readonly uri: string; readonly type: 1 | 2 | 3 }>) => number;
	};
	/** AO-17 P2: file access for LSH-routed capabilities (read for diagnostics/format; write for format). */
	files?: {
		read: (absolutePath: string) => Promise<string | null>;
		write: (absolutePath: string, text: string) => Promise<{ ok: boolean; error?: string }>;
		/** AO-17 P1 batch 16: stat one absolute path; 'missing' when it does not exist. */
		stat?: (absolutePath: string) => Promise<'file' | 'folder' | 'missing'>;
	};
	/** AO-17 P1: persisted editor-buffer snapshot handed over by the renderer before the last window closed (plan 33 §). Batch 24: asks for the snapshot of one workspace (undefined = no workspace context). Returns null when no snapshot exists for it. */
	buffers?: {
		read: (workspace?: string) => Promise<unknown[] | null>;
	};
}

export interface DshHeadlessOutcome {
	readonly ok: boolean;
	readonly value?: unknown;
	readonly error?: string;
}

export interface DshHeadlessJob {
	readonly id: string;
	readonly capability: string;
	readonly args: unknown;
	readonly target?: { readonly workspace?: string };
}

/** Group porcelain-v1 entries by change class (same labels as the Host scm_status tool). */
export function groupPorcelainCounts(porcelain: string): { label: string; count: number }[] {
	const groups = new Map<string, number>();
	for (const line of porcelain.split('\n')) {
		if (line.length < 2) continue;
		const status = line.slice(0, 2);
		const chars = status.split('');
		const has = (ch: string): boolean => chars.includes(ch);
		const unmerged = has('U') || ['DD', 'AA', 'AU', 'UA', 'DU', 'UD'].includes(status);
		const label = unmerged ? 'Conflict'
			: status === '??' ? 'Untracked'
				: has('R') ? 'Renamed'
					: has('C') ? 'Copied'
						: has('D') ? 'Deletion'
							: has('A') ? 'Addition'
								: (has('M') || has('T')) ? 'Modification' : 'Other';
		groups.set(label, (groups.get(label) ?? 0) + 1);
	}
	return [...groups].map(([label, count]) => ({ label, count }));
}

function workspaceOf(job: DshHeadlessJob): string | undefined {
	const ws = job.target?.workspace;
	return typeof ws === 'string' && ws.trim().length > 0 ? ws : undefined;
}

/** AO-17 P1 batch 16: `.dshignore` (gitignore subset) — same rule dialect as the renderer DshIgnoreMatcher (dshIgnore.ts). */
export interface DshIgnoreRule {
	readonly negate: boolean;
	readonly regex: RegExp;
}

function dshIgnoreGlobToRegExp(glob: string, matchFromStart: boolean): RegExp {
	let source = '';
	for (let i = 0; i < glob.length; i++) {
		const ch = glob[i];
		if (ch === '*' && glob[i + 1] === '*') {
			source += '.*';
			i++;
			if (glob[i + 1] === '/') {
				i++;
			}
			continue;
		}
		if (ch === '*') {
			source += '[^/]*';
			continue;
		}
		if (ch === '?') {
			source += '[^/]';
			continue;
		}
		if ('+|(){}^$'.includes(ch) || ch === '.' || ch === '[' || ch === ']' || ch === '\\') {
			source += '\\' + ch;
			continue;
		}
		source += ch;
	}
	const body = matchFromStart ? `^${source}(?:/.*)?$` : `(^|/)${source}(?:/.*)?$`;
	return new RegExp(body);
}

/** Parse `.dshignore` text (gitignore subset: `!` negation, trailing `/` directory-only, leading `/` anchored, `*` `**` `?`). */
export function parseDshIgnore(content: string): DshIgnoreRule[] {
	const rules: DshIgnoreRule[] = [];
	for (const raw of content.split(/\r?\n/)) {
		const line = raw.trim();
		if (line.length === 0 || line.startsWith('#')) continue;
		let pattern = line;
		let negate = false;
		if (pattern.startsWith('!')) { negate = true; pattern = pattern.slice(1); }
		if (pattern.length === 0) continue;
		if (pattern.endsWith('/')) pattern = pattern.slice(0, -1);
		const anchored = pattern.startsWith('/');
		if (anchored) pattern = pattern.slice(1);
		rules.push({ negate, regex: dshIgnoreGlobToRegExp(pattern, anchored || pattern.includes('/')) });
	}
	return rules;
}

/** True when the workspace-relative POSIX path matches the `.dshignore` rules (last matching rule wins). */
export function isDshIgnoredByRules(rules: readonly DshIgnoreRule[], relativePath: string): boolean {
	const path = relativePath.replace(/\\/g, '/').replace(/^\.\//, '');
	let ignored = false;
	for (const rule of rules) {
		if (rule.regex.test(path) || rule.regex.test(path + '/')) ignored = !rule.negate;
	}
	return ignored;
}

/** AO-17 P1 batch 24: `ide.buffers` snapshot layout (plan 33 §5: one persisted snapshot, kept per workspace). */
export interface DshBuffersSnapshot { readonly version: 2; readonly byWorkspace: Readonly<Record<string, unknown[]>>; }
/** Normalised workspace key for buffers snapshots: '' when unknown/blank; slash-normalised, trailing slashes stripped, lower-cased. */
export function normalizeDshBufferWorkspace(workspace: unknown): string {
	if (typeof workspace !== 'string') return '';
	const key = workspace.trim();
	if (key.length === 0) return '';
	return key.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}
function buffersListOf(payload: unknown): unknown[] | null {
	if (Array.isArray(payload)) return payload;
	if (payload !== null && typeof payload === 'object' && Array.isArray((payload as { buffers?: unknown }).buffers)) return (payload as { buffers: unknown[] }).buffers;
	return null;
}
/** Read any stored snapshot shape (v2 document, legacy array, legacy `{buffers}`) into the per-workspace map. Legacy untagged snapshots live under '' and never leak into a named workspace. */
export function normalizeDshBuffersSnapshot(stored: unknown): DshBuffersSnapshot {
	const byWorkspace: Record<string, unknown[]> = {};
	if (stored !== null && typeof stored === 'object' && !Array.isArray(stored) && (stored as { version?: unknown }).version === 2) {
		const map = (stored as { byWorkspace?: unknown }).byWorkspace;
		if (map !== null && typeof map === 'object' && !Array.isArray(map)) {
			for (const [k, v] of Object.entries(map as Record<string, unknown>)) { if (Array.isArray(v)) byWorkspace[normalizeDshBufferWorkspace(k)] = v; }
			return { version: 2, byWorkspace };
		}
	}
	const legacy = buffersListOf(stored);
	if (legacy !== null) byWorkspace[''] = legacy;
	return { version: 2, byWorkspace };
}
/** Merge one renderer submission into the stored snapshot for its workspace (never overwrites another workspace's bucket). */
export function mergeDshBuffersSnapshot(stored: unknown, workspace: unknown, payload: unknown): DshBuffersSnapshot {
	const current = normalizeDshBuffersSnapshot(stored);
	const list = buffersListOf(payload);
	if (list === null) return current;
	const byWorkspace: Record<string, unknown[]> = { ...current.byWorkspace };
	byWorkspace[normalizeDshBufferWorkspace(workspace)] = list;
	return { version: 2, byWorkspace };
}
/** Pick the snapshot for one workspace: exact bucket only; never another workspace's list. */
export function pickDshBuffersSnapshot(stored: unknown, workspace: unknown): unknown[] | null {
	const doc = normalizeDshBuffersSnapshot(stored);
	const hit = doc.byWorkspace[normalizeDshBufferWorkspace(workspace)];
	return hit !== undefined ? hit : null;
}
/**
 * AO-17 P2 batch 41 (plan 33 §7.3 格式化「保持原 EOL/编码」): re-apply the source document's BOM and dominant line ending
 * to the text a language server returned. The bundled JSON/CSS servers already echo CRLF and the BOM, but the
 * tsserver adapter drops a leading BOM and any server may normalise EOL — the write-back must not silently change
 * the file's encoding marker or line endings. Pure; empty formatted text is returned unchanged.
 */
export function applyDshFormatStyle(original: string, formatted: string): string {
	if (typeof original !== 'string' || typeof formatted !== 'string' || formatted.length === 0) return formatted;
	let out = formatted;
	const hadBom = original.charCodeAt(0) === 0xFEFF;
	const hasBom = out.charCodeAt(0) === 0xFEFF;
	if (hadBom && !hasBom) out = '\uFEFF' + out;
	else if (!hadBom && hasBom) out = out.slice(1);
	if (original.includes('\r\n')) out = out.replace(/\r?\n/g, '\r\n');
	else if (original.includes('\n')) out = out.replace(/\r\n/g, '\n');
	return out;
}

export function createDshHeadlessExecutor(ports: DshHeadlessPorts) {
	async function scmStatus(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		const cwd = workspaceOf(job);
		if (cwd === undefined) return { ok: false, error: 'headless ide.scmStatus needs a workspace in target.workspace' };
		let result: DshHeadlessRunResult;
		try {
			result = await ports.runGit(['-C', cwd, 'status', '--porcelain=v1'], cwd);
		} catch (error) {
			return { ok: false, error: `headless ide.scmStatus: git unavailable: ${error instanceof Error ? error.message : String(error)}` };
		}
		if (typeof result.code === 'number' && result.code !== 0) {
			return { ok: false, error: `headless ide.scmStatus: git exited ${result.code}: ${(result.stderr ?? '').trim().slice(0, 200)}` };
		}
		const groups = groupPorcelainCounts(result.stdout);
		return {
			ok: true,
			value: {
				repositoryCount: 1,
				repositories: [{ label: 'git', root: '.', groups }],
				source: 'headless',
			},
		};
	}

	/** AO-17 P1 (plan 33 §6.3): with args.query, run ripgrep in the workspace (windowless) and answer the searchView shape. */
	async function searchView(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		const args = job.args !== null && typeof job.args === 'object' ? job.args as Record<string, unknown> : {};
		const query = typeof args.query === 'string' && args.query.length > 0 ? args.query : undefined;
		if (query === undefined) return { ok: true, value: { open: false, query: null, count: 0, matches: [], source: 'headless' } };
		if (ports.runRg === undefined) return { ok: false, error: 'headless ide.searchView needs a ripgrep port (runRg)' };
		const cwd = workspaceOf(job);
		if (cwd === undefined) return { ok: false, error: 'headless ide.searchView needs a workspace in target.workspace' };
		const limit = typeof args.limit === 'number' && Number.isInteger(args.limit) && args.limit > 0 ? Math.min(args.limit, 200) : 30;
		// AO-17 P1 batch 22: windowless searchView honours `.dshignore` (same rule dialect as statPath / renderer DshIgnoreMatcher);
		// read once per search; absent port/file → no rules (the plain rg args stay unchanged).
		let ignoreRules: DshIgnoreRule[] = [];
		if (ports.files !== undefined && typeof ports.files.read === 'function') {
			try { const ignoreText = await ports.files.read(`${cwd.replace(/\\/g, '/').replace(/\/+$/, '')}/.dshignore`); if (ignoreText !== null) ignoreRules = parseDshIgnore(ignoreText); } catch { /* rules unavailable: continue without filtering */ }
		}
		let result: DshHeadlessRunResult;
		try {
			result = await ports.runRg(['--json', '--color', 'never', '-e', query, '.'], cwd);
		} catch (error) {
			return { ok: false, error: `headless ide.searchView: ripgrep unavailable: ${error instanceof Error ? error.message : String(error)}` };
		}
		if (typeof result.code === 'number' && result.code !== 0 && result.code !== 1) {
			return { ok: false, error: `headless ide.searchView: ripgrep exited ${result.code}: ${(result.stderr ?? '').trim().slice(0, 200)}` };
		}
		const matches: { label: string; path: string; line: number; preview: string }[] = [];
		const files = new Set<string>();
		let total = 0;
		for (const raw of result.stdout.split('\n')) {
			if (raw.trim().length === 0) continue;
			let event: { type?: string; data?: { path?: { text?: string }; line_number?: number; lines?: { text?: string }; submatches?: { start?: number; end?: number }[] } };
			try { event = JSON.parse(raw) } catch { continue }
			if (event.type !== 'match' || event.data === undefined) continue;
			const path = (event.data.path?.text ?? '').replace(/^\.\//, '').replace(/\\/g, '/');
			if (ignoreRules.length > 0 && isDshIgnoredByRules(ignoreRules, path)) continue; // `.dshignore`d paths never surface in windowless search results
			const line = typeof event.data.line_number === 'number' ? event.data.line_number : 0;
			const text = (event.data.lines?.text ?? '').replace(/\r?\n$/, '');
			const sub = event.data.submatches?.[0];
			const preview = sub !== undefined && typeof sub.start === 'number' && typeof sub.end === 'number' ? text.slice(sub.start, sub.end) : text.trim();
			total++; files.add(path);
			if (matches.length < limit) matches.push({ label: `${path}:${line}`, path, line, preview: preview.length > 0 ? preview : text.trim().slice(0, 200) });
		}
		return { ok: true, value: { open: true, query, count: total, fileCount: files.size, matches, source: 'headless' } };
	}
	/** AO-17 P2: resolve args.path against the workspace and refuse escapes. */
	function insideWorkspace(workspace: string, path: string): string | null {
		const p = path.trim().replace(/\\/g, '/');
		if (p.length === 0) return null;
		if (p.includes('..')) return null;
		const ws = workspace.replace(/\\/g, '/').replace(/\/+$/, '');
		const lower = (s: string): string => (/^[A-Za-z]:/.test(s) ? s.toLowerCase() : s);
		const full = p.startsWith('/') || /^[A-Za-z]:/.test(p) ? p : `${ws}/${p}`;
		return lower(full).startsWith(lower(ws) + '/') ? full : null;
	}
	function relLabel(workspace: string, absolute: string): string {
		return absolute.replace(/\\/g, '/').slice(workspace.replace(/\\/g, '/').replace(/\/+$/, '').length + 1);
	}
	/** AO-17 P2 batch 21: `.dshignore` check shared by windowless LSH diagnostics/format and statPath (same rule dialect as the renderer DshIgnoreMatcher). */
	async function dshIgnored(cwd: string, label: string): Promise<boolean> {
		if (ports.files === undefined || typeof ports.files.read !== 'function') return false;
		let ignoreText: string | null = null;
		try { ignoreText = await ports.files.read(`${cwd.replace(/\\/g, '/').replace(/\/+$/, '')}/.dshignore`); } catch { ignoreText = null; }
		return ignoreText !== null && isDshIgnoredByRules(parseDshIgnore(ignoreText), label);
	}
	async function lshDiagnostics(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		if (ports.lsh === undefined) return { ok: false, error: 'no-language-service: LSH is not configured' };
		if (ports.files === undefined) return { ok: false, error: 'no-language-service: LSH file port is not configured' };
		const args = job.args !== null && typeof job.args === 'object' ? job.args as Record<string, unknown> : {};
		const rawPath = typeof args.path === 'string' ? args.path : '';
		const cwd = workspaceOf(job);
		if (cwd === undefined) return { ok: false, error: 'headless ide.diagnostics needs a workspace in target.workspace' };
		// AO-17 P2 batch 35: workspace scope returns the diagnostics the LSH already published for this workspace (plan 33 §7.3: no full scan).
		if (args.scope === 'workspace') {
			if (typeof ports.lsh.cachedDiagnostics !== 'function') return { ok: false, error: 'no-language-service: LSH diagnostics cache is not available' };
			const cached = ports.lsh.cachedDiagnostics(cwd);
			if (!cached.ok) return { ok: false, error: cached.error };
			const all = cached.items as Array<{ severity?: string; path?: string }>;
			const relevant = all.filter((i) => i.severity === 'error' || i.severity === 'warning');
			const kept: Array<{ severity?: string; path?: string }> = [];
			for (const i of relevant) { if (typeof i.path === 'string' && await dshIgnored(cwd, i.path)) continue; kept.push(i); }
			return { ok: true, value: { count: kept.length, truncated: kept.length > 50, items: kept.slice(0, 50), source: 'lsh', scope: 'workspace', cached: true } };
		}
		const full = insideWorkspace(cwd, rawPath);
		if (full === null) return { ok: false, error: `path ${rawPath} is outside the workspace` };
		// AO-17 P2 batch 21: windowless LSH reads obey `.dshignore` like statPath and the renderer.
		if (await dshIgnored(cwd, relLabel(cwd, full))) return { ok: false, error: `path ${relLabel(cwd, full)} is ignored by .dshignore` };
		const text = await ports.files.read(full);
		if (text === null) return { ok: false, error: `file not readable: ${rawPath}` };
		const res = await ports.lsh.diagnostics(cwd, relLabel(cwd, full), text, 2500);
		if (!res.ok) return { ok: false, error: res.error };
		const items = res.items as Array<{ severity?: string }>;
		const relevant = items.filter((i) => i.severity === 'error' || i.severity === 'warning');
		return { ok: true, value: { path: relLabel(cwd, full), count: relevant.length, truncated: relevant.length > 50, items: relevant.slice(0, 50), source: 'lsh' } };
	}
	async function lshFormat(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		if (ports.lsh === undefined) return { ok: false, error: 'no-language-service: LSH is not configured' };
		if (ports.files === undefined) return { ok: false, error: 'no-language-service: LSH file port is not configured' };
		const args = job.args !== null && typeof job.args === 'object' ? job.args as Record<string, unknown> : {};
		const rawPath = typeof args.path === 'string' ? args.path : '';
		const cwd = workspaceOf(job);
		if (cwd === undefined) return { ok: false, error: 'headless ide.format needs a workspace in target.workspace' };
		const full = insideWorkspace(cwd, rawPath);
		if (full === null) return { ok: false, error: `path ${rawPath} is outside the workspace` };
		// AO-17 P2 batch 21: windowless LSH format must not read or rewrite a `.dshignore`d file.
		if (await dshIgnored(cwd, relLabel(cwd, full))) return { ok: false, error: `path ${relLabel(cwd, full)} is ignored by .dshignore` };
		const text = await ports.files.read(full);
		if (text === null) return { ok: false, error: `file not readable: ${rawPath}` };
		const res = await ports.lsh.format(cwd, relLabel(cwd, full), text, 10000);
		if (!res.ok) return { ok: false, error: res.error };
		const label = relLabel(cwd, full);
		if (res.text === null) return { ok: true, value: { path: label, formatted: false, reason: 'no edits', source: 'lsh' } };
		if (res.text === text) return { ok: true, value: { path: label, formatted: true, source: 'lsh' } };
		// AO-17 P2 batch 41: keep the original BOM / line endings (plan 33 §7.3 「保持原 EOL/编码」) on the way to disk.
		const styled = applyDshFormatStyle(text, res.text);
		const written = await ports.files.write(full, styled);
		if (!written.ok) return { ok: false, error: `cannot write ${label}: ${written.error ?? 'unknown'}` };
		// AO-17 P2 batch 41: tell this workspace's live LSP sessions that the file changed on disk (plan 33 §7.3
		// workspace/didChangeWatchedFiles); the host drops that uri's cached diagnostics for type 2 so a later
		// workspace-scope read cannot serve a stale entry. Best effort: a port without the method is an old caller.
		try { ports.lsh.notifyWatchedFiles?.(cwd, [{ uri: 'file:///' + full.replace(/\\/g, '/').replace(/^\/+/, ''), type: 2 }]); } catch { /* notification must not fail a completed write */ }
		return { ok: true, value: { path: label, formatted: true, source: 'lsh' } };
	}
	/** AO-17 P1 batch 16: stat one path for a windowless `ide.statPath` (plan 33 §6.3). Workspace boundary + `.dshignore`. */
	async function statPath(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		const cwd = workspaceOf(job);
		if (cwd === undefined) return { ok: false, error: 'headless ide.statPath needs a workspace in target.workspace' };
		const args = job.args !== null && typeof job.args === 'object' ? job.args as Record<string, unknown> : {};
		const rawPath = typeof args.path === 'string' ? args.path : '';
		if (rawPath.trim().length === 0) return { ok: true, value: { kind: 'missing', path: '', source: 'headless' } };
		const full = insideWorkspace(cwd, rawPath);
		if (full === null) return { ok: false, error: `path ${rawPath} is outside the workspace` };
		if (ports.files === undefined || typeof ports.files.stat !== 'function') return { ok: false, error: 'headless ide.statPath needs a files.stat port' };
		const label = relLabel(cwd, full);
		// `.dshignore`: the renderer refuses Agent/@/ide.* reads of ignored paths (dshIgnore.ts); windowless reads obey the same rules.
		if (await dshIgnored(cwd, label)) return { ok: false, error: `path ${label} is ignored by .dshignore` };
		let kind: 'file' | 'folder' | 'missing';
		try { kind = await ports.files.stat(full); } catch (error) {
			return { ok: false, error: `headless ide.statPath: stat failed: ${error instanceof Error ? error.message : String(error)}` };
		}
		return { ok: true, value: { kind, path: label, source: 'headless' } };
	}
	async function execute(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		switch (job.capability) {
			case 'ide.scmStatus':
				return scmStatus(job);
			case 'ide.buffers': {
				// AO-17 P1: the renderer hands its open-editor list to main before the last window closes; the windowless core reads that persisted snapshot and marks it stale (it is a point-in-time copy, not a live model). No snapshot → the empty shape.
				let buffers: unknown[] | null = null;
				try { buffers = ports.buffers === undefined ? null : await ports.buffers.read(workspaceOf(job)); } catch { buffers = null; } // batch 24: only this workspace's snapshot
				if (buffers === null || !Array.isArray(buffers)) return { ok: true, value: { count: 0, buffers: [], stale: true, source: 'headless' } };
				return { ok: true, value: { count: buffers.length, buffers, stale: true, source: 'headless' } };
			}
			case 'ide.searchView':
				return searchView(job);
			case 'ide.statPath':
				return statPath(job);
			case 'ide.diagnostics':
				return lshDiagnostics(job);
			case 'ide.format':
				return lshFormat(job);
			default:
				return { ok: false, error: `headless executor does not implement ${job.capability} yet` };
		}
	}

	return { execute };
}

export type DshHeadlessExecutor = ReturnType<typeof createDshHeadlessExecutor>;
