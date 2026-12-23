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
 */

export interface DshHeadlessRunResult {
	readonly stdout: string;
	readonly stderr?: string;
	readonly code?: number;
}

export interface DshHeadlessPorts {
	/** Run `git` in `cwd` with `args`. Reject or resolve with non-zero code when git is unavailable. */
	runGit: (args: string[], cwd: string) => Promise<DshHeadlessRunResult>;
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

	async function execute(job: DshHeadlessJob): Promise<DshHeadlessOutcome> {
		switch (job.capability) {
			case 'ide.scmStatus':
				return scmStatus(job);
			case 'ide.buffers':
				return { ok: true, value: { count: 0, buffers: [], stale: true, source: 'headless' } };
			case 'ide.searchView':
				return { ok: true, value: { open: false, query: null, count: 0, matches: [], source: 'headless' } };
			default:
				return { ok: false, error: `headless executor does not implement ${job.capability} yet` };
		}
	}

	return { execute };
}

export type DshHeadlessExecutor = ReturnType<typeof createDshHeadlessExecutor>;
