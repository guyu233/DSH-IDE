/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { join } from '../../../base/common/path.js';

/**
 * Shape of `%LOCALAPPDATA%/dsh-ide/borrow-manifest.json` written by
 * `dsh-ide-plugin/launch/borrow` when the Host materialises Desktop resources.
 */
export interface IDshBorrowResource {
	readonly kind: string;
	readonly action: string;
	readonly path: string | null;
	readonly source?: string | null;
	readonly envKey?: string | null;
	readonly group?: string;
}

export interface IDshBorrowManifest {
	readonly version: number;
	readonly updatedAt: string;
	readonly dshRoot: string;
	readonly electronVersion: string;
	readonly runtimeDir: string;
	readonly appDir: string;
	readonly stateRoot: string;
	readonly resources: Record<string, IDshBorrowResource>;
	readonly envOverlay?: Record<string, string>;
	readonly manifestFile?: string;
	readonly installLayout?: {
		readonly asar?: string;
		readonly unpacked?: string;
		readonly primaryRuntime?: string;
	};
	readonly desktopToolchain?: {
		readonly versionsJson?: string | null;
		readonly runtimeJson?: string | null;
		readonly versions?: Record<string, unknown> | null;
		readonly runtime?: {
			readonly desktopVersion?: string | null;
			readonly platform?: string | null;
			readonly arch?: string | null;
			readonly node?: string | null;
			readonly pnpm?: string | null;
			readonly python?: string | null;
			readonly payloadDigest?: string | null;
		} | null;
	};
}

export function dshIdeStateRoot(): string {
	const local = process.env['LOCALAPPDATA'];
	if (local) {
		return join(local, 'dsh-ide');
	}
	// Browser-safe fallback (no node:os). Matches plugin `stateRoot` on Windows.
	const home = process.env['USERPROFILE'] || process.env['HOME'];
	if (home) {
		return join(home, 'AppData', 'Local', 'dsh-ide');
	}
	return join('AppData', 'Local', 'dsh-ide');
}

export function dshBorrowManifestPath(): string {
	return join(dshIdeStateRoot(), 'borrow-manifest.json');
}

/** Well-known env keys stamped into the IDE process by the borrow layer. */
export const DSH_BORROW_ENV = {
	node: 'DSH_IDE_BORROWED_NODE',
	pnpm: 'DSH_IDE_BORROWED_PNPM',
	pnpx: 'DSH_IDE_BORROWED_PNPX',
	python: 'DSH_IDE_BORROWED_PYTHON',
	/** System git (PATH-first, same idea as DSH `resolveExecutable('git')`). */
	git: 'DSH_IDE_BORROWED_GIT',
	shimBin: 'DSH_IDE_BORROWED_SHIM_BIN',
	dshCliBin: 'DSH_IDE_BORROWED_DSH_CLI_BIN',
	clientModules: 'DSH_IDE_BORROWED_CLIENT_MODULES',
	asar: 'DSH_IDE_BORROWED_ASAR',
	/** `resources/app.asar.unpacked` â€?future sharp / speech / office natives. */
	unpacked: 'DSH_IDE_BORROWED_UNPACKED',
	/** `resources/runtime/versions.json` (node/pnpm pins). */
	versionsJson: 'DSH_IDE_BORROWED_VERSIONS_JSON',
	/** `resources/runtime/primary-runtime/runtime.json` (desktopVersion, digest, â€?. */
	runtimeJson: 'DSH_IDE_BORROWED_RUNTIME_JSON',
} as const;

export function borrowedPathFromEnv(key: keyof typeof DSH_BORROW_ENV): string | undefined {
	const name = DSH_BORROW_ENV[key];
	const value = process.env[name];
	return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function pathEnvKey(env: NodeJS.Dict<string>): string {
	if (typeof process !== 'undefined' && process.platform === 'win32') {
		const hit = Object.keys(env).find(k => k.toLowerCase() === 'path');
		return hit ?? 'Path';
	}
	return 'PATH';
}

function dirnameLike(filePath: string): string {
	const normalized = filePath.replace(/[/\\]+$/, '');
	const idx = Math.max(normalized.lastIndexOf('/'), normalized.lastIndexOf('\\'));
	return idx >= 0 ? normalized.slice(0, idx) : normalized;
}

function prependPathDir(env: NodeJS.Dict<string>, dir: string): void {
	const key = pathEnvKey(env);
	const sep = typeof process !== 'undefined' && process.platform === 'win32' ? ';' : ':';
	const current = env[key] ?? '';
	const parts = current.split(sep).filter(Boolean);
	if (parts.some(p => p.toLowerCase() === dir.toLowerCase())) {
		return;
	}
	env[key] = parts.length ? `${dir}${sep}${current}` : dir;
}

/**
 * Browser / electron-browser safe: only rearranges PATH from already-published
 * `DSH_IDE_BORROWED_*` variables (no filesystem access). Prefers shimBin + dshCliBin
 * ahead of individual tool dirs (last prepend would otherwise bury the shims).
 */
export function applyDshBorrowedToolPathsFromEnv(env: NodeJS.Dict<string>): string[] {
	const applied: string[] = [];
	const preferred: string[] = [];

	const pushPreferred = (dir: string, label: string): void => {
		if (!dir) {
			return;
		}
		if (preferred.some(p => p.toLowerCase() === dir.toLowerCase())) {
			return;
		}
		preferred.push(dir);
		applied.push(label);
	};

	const shimBin = env[DSH_BORROW_ENV.shimBin];
	if (typeof shimBin === 'string' && shimBin) {
		pushPreferred(shimBin, 'shimBin');
	}
	const dshCliBin = env[DSH_BORROW_ENV.dshCliBin];
	if (typeof dshCliBin === 'string' && dshCliBin) {
		pushPreferred(dshCliBin, 'dshCliBin');
	}
	for (const id of ['node', 'python', 'pnpm', 'pnpx', 'git'] as const) {
		const tool = env[DSH_BORROW_ENV[id]];
		if (typeof tool !== 'string' || !tool) {
			continue;
		}
		pushPreferred(dirnameLike(tool), id);
	}

	// Apply front-to-back by prepending in reverse so shimBin stays parts[0].
	for (let i = preferred.length - 1; i >= 0; i--) {
		prependPathDir(env, preferred[i]);
	}
	return applied;
}
