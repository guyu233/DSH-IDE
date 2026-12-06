/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Host-asar allow / deny policy for single-package `dsh-client-*` loads.
 *
 * Product direction (质量纲领 stage-1): **shrink** {@link DSH_HOST_ASAR_PACKAGE_ALLOWLIST}
 * toward empty by syncing packages into `dsh/client/`, then prefer
 * `DSH_IDE_HOST_ASAR=0`. Hybrid asar is a temporary bridge, not a permanent lane.
 *
 * Callers must use {@link canLoadDshClientFromHostAsar} — do not open-code
 * “if borrow env, load from asar”.
 *
 * ## Invariants (enforced by {@link canLoadDshClientFromHostAsar})
 * 1. **In-tree wins forever** — if `dirName` is in `lib-manifest.json`, return
 *    false. Promoting a package into `dsh/client` automatically stops asar use.
 * 2. **Deny list wins over allow list** — `ui-layout` stays IDE compose-shell.
 * 3. **Allow list is closed** — unknown dirs never load from asar (fall through
 *    to Host HTTP). Only add after Desktop ships a compatible `lib/` and the IDE
 *    does not patch that package; remove as soon as in-tree.
 * 4. **Kill switch** — `DSH_IDE_HOST_ASAR=0` disables regardless of allowlist.
 * 5. **Borrow required** — no `CLIENT_MODULES` / `ASAR` ⇒ disabled.
 *
 * ## Env ownership
 * `common/` never reads a free `process` binding. Pass sandbox `process.env`
 * from `electron-browser` (or an explicit fixture in tests).
 *
 * ## Temporary extras
 * `DSH_IDE_HOST_ASAR_ALLOW=ui-foo,ui-bar` appends dir names for local
 * experiments only — never product default.
 */

/** Dir names under `dsh/client/` (and asar `dsh-client-<dir>`) that must never use host-asar. */
export const DSH_HOST_ASAR_PACKAGE_DENYLIST: ReadonlySet<string> = new Set([
	/** Official AppFrame — IDE replaces with compose-shell. */
	'ui-layout',
	/** Not a Host package id, but keep explicit if URLs ever use it. */
	'compose-shell',
]);

/**
 * Closed allowlist for Desktop asar loads. Prefer empty: promote into
 * `dsh/client` + `lib-manifest` (in-tree wins) or fall through to Host HTTP.
 * `DSH_IDE_HOST_ASAR_ALLOW` remains for local experiments only.
 *
 * Session / settings / plugin UI packages are now in-tree (2026-12-06 sync).
 */
export const DSH_HOST_ASAR_PACKAGE_ALLOWLIST: ReadonlySet<string> = new Set([
]);

export interface IDshHostAsarEligibilityInput {
	/** Short dir name, e.g. `ui-plugin-market`. */
	readonly dirName: string;
	/** Package dirs from in-tree `lib-manifest.json`. */
	readonly inTreePackages: ReadonlySet<string>;
	/** Borrow / kill-switch env from the sandbox or test fixture. */
	readonly env: NodeJS.Dict<string>;
}

/**
 * True only when every host-asar guard passes for `dirName`.
 * Combo URLs must be split before calling — never pass a `??` reference.
 */
export function canLoadDshClientFromHostAsar(input: IDshHostAsarEligibilityInput): boolean {
	const { env } = input;
	if (env['DSH_IDE_HOST_ASAR'] === '0') {
		return false;
	}
	if (!hostAsarBorrowRootsAvailable(env)) {
		return false;
	}
	if (input.inTreePackages.has(input.dirName)) {
		return false;
	}
	if (DSH_HOST_ASAR_PACKAGE_DENYLIST.has(input.dirName)) {
		return false;
	}
	if (DSH_HOST_ASAR_PACKAGE_ALLOWLIST.has(input.dirName)) {
		return true;
	}
	return parseHostAsarAllowEnvExtras(env).has(input.dirName);
}

/** Borrow env present so a modules root can be derived. */
export function hostAsarBorrowRootsAvailable(env: NodeJS.Dict<string>): boolean {
	const modules = env['DSH_IDE_BORROWED_CLIENT_MODULES'];
	const asar = env['DSH_IDE_BORROWED_ASAR'];
	return (typeof modules === 'string' && modules.length > 0)
		|| (typeof asar === 'string' && asar.length > 0);
}

/**
 * Absolute `@deepseek-ai` modules directory inside Desktop asar (or unpacked).
 * Prefers `DSH_IDE_BORROWED_CLIENT_MODULES`; else derives from `DSH_IDE_BORROWED_ASAR`.
 */
export function resolveDshHostAsarClientModulesRoot(env: NodeJS.Dict<string>): string | undefined {
	const modules = env['DSH_IDE_BORROWED_CLIENT_MODULES'];
	if (typeof modules === 'string' && modules.length > 0) {
		return modules;
	}
	const asar = env['DSH_IDE_BORROWED_ASAR'];
	if (typeof asar === 'string' && asar.length > 0) {
		return joinFs(asar, 'dsh', 'node_modules', '@deepseek-ai');
	}
	return undefined;
}

/** Comma/semicolon-separated short dir names from `DSH_IDE_HOST_ASAR_ALLOW`. */
export function parseHostAsarAllowEnvExtras(env: NodeJS.Dict<string>): ReadonlySet<string> {
	const raw = env['DSH_IDE_HOST_ASAR_ALLOW'];
	if (typeof raw !== 'string' || raw.trim().length === 0) {
		return new Set();
	}
	const out = new Set<string>();
	for (const part of raw.split(/[,;]/)) {
		const dir = part.trim();
		if (dir.length > 0 && !DSH_HOST_ASAR_PACKAGE_DENYLIST.has(dir)) {
			out.add(dir);
		}
	}
	return out;
}

function joinFs(root: string, ...parts: string[]): string {
	const sep = root.includes('\\') ? '\\' : '/';
	const cleaned = parts.map(p => p.replace(/^[/\\]+|[/\\]+$/g, ''));
	return [root.replace(/[/\\]+$/, ''), ...cleaned].join(sep);
}
