/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { existsSync } from 'fs';
import { dirname } from '../../../base/common/path.js';
import { DSH_BORROW_ENV, type IDshBorrowManifest } from '../common/dshBorrow.js';
import { readDshBorrowManifest } from './dshBorrowManifest.js';

const APPLIED_FLAG = 'DSH_IDE_BORROW_PATHS_APPLIED';

export interface IDshBorrowPathApplication {
	readonly id: string;
	readonly path: string;
	readonly dir: string;
}

function pathKey(env: NodeJS.ProcessEnv): 'Path' | 'PATH' {
	if (process.platform === 'win32') {
		const hit = Object.keys(env).find(k => k.toLowerCase() === 'path');
		return (hit as 'Path' | 'PATH' | undefined) ?? 'Path';
	}
	return 'PATH';
}

export function prependDirToPathEnv(env: NodeJS.ProcessEnv, dir: string): void {
	const key = pathKey(env);
	const current = env[key] ?? '';
	const sep = process.platform === 'win32' ? ';' : ':';
	const parts = current.split(sep).filter(Boolean);
	if (parts.some(p => p.toLowerCase() === dir.toLowerCase())) {
		return;
	}
	env[key] = parts.length ? `${dir}${sep}${current}` : dir;
}

function resolveToolPath(
	id: keyof typeof DSH_BORROW_ENV,
	env: NodeJS.ProcessEnv,
	manifest: IDshBorrowManifest | undefined,
): string | undefined {
	const fromEnv = env[DSH_BORROW_ENV[id]];
	// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
	if (typeof fromEnv === 'string' && fromEnv && existsSync(fromEnv)) {
		return fromEnv;
	}
	const fromManifest = manifest?.resources?.[id]?.path
		?? manifest?.envOverlay?.[DSH_BORROW_ENV[id]];
	// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
	if (typeof fromManifest === 'string' && fromManifest && existsSync(fromManifest)) {
		return fromManifest;
	}
	return undefined;
}

/**
 * Put Desktop-borrowed tool directories on PATH.
 *
 * Order (front → back):
 * 1. shimBin — node.cmd / pnpm.cmd / python.cmd / git.cmd (Windows-friendly)
 * 2. dshCliBin — official `dsh.cmd` from the Desktop install
 * 3. node / python / pnpm / git package dirs (exe / cjs fallbacks)
 *
 * Also used for the integrated terminal after shell-env merge.
 * System git is PATH-aligned with DSH Host (not Desktop-bundled).
 */
export function applyDshBorrowedToolPaths(
	env: NodeJS.ProcessEnv = process.env,
	manifest: IDshBorrowManifest | undefined = readDshBorrowManifest(),
): readonly IDshBorrowPathApplication[] {
	const applied: IDshBorrowPathApplication[] = [];

	const shimBin = resolveToolPath('shimBin', env, manifest);
	if (shimBin) {
		env[DSH_BORROW_ENV.shimBin] = shimBin;
		prependDirToPathEnv(env, shimBin);
		applied.push({ id: 'shimBin', path: shimBin, dir: shimBin });
	}

	const dshCliBin = resolveToolPath('dshCliBin', env, manifest);
	if (dshCliBin) {
		env[DSH_BORROW_ENV.dshCliBin] = dshCliBin;
		prependDirToPathEnv(env, dshCliBin);
		applied.push({ id: 'dshCliBin', path: dshCliBin, dir: dshCliBin });
	}

	for (const id of ['node', 'python', 'pnpm', 'pnpx', 'git'] as const) {
		const toolPath = resolveToolPath(id, env, manifest);
		if (!toolPath) {
			continue;
		}
		env[DSH_BORROW_ENV[id]] = toolPath;
		const dir = dirname(toolPath);
		prependDirToPathEnv(env, dir);
		applied.push({ id, path: toolPath, dir });
	}

	if (applied.length) {
		env[APPLIED_FLAG] = '1';
	}
	return applied;
}

/** Apply onto `process.env` once at IDE main-process boot. */
export function installDshBorrowedToolPaths(): readonly IDshBorrowPathApplication[] {
	return applyDshBorrowedToolPaths(process.env);
}
