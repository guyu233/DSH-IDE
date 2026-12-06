/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH client UI package asset source policy for the native shell.
 *
 * Borrow already publishes Desktop paths:
 * - `DSH_IDE_BORROWED_CLIENT_MODULES` → `…/app.asar/dsh/node_modules/@deepseek-ai`
 * - `DSH_IDE_BORROWED_ASAR` → `…/resources/app.asar`
 *
 * This module only decides *which strategy* is active. Path allowlisting and
 * hard denies live in `dshClientHostAsarPolicy.ts` — keep those guards in sync
 * when expanding host-asar coverage.
 *
 * ## Resolution order (hybrid)
 * 1. IDE compose-shell for `ui-layout` (never Desktop AppFrame)
 * 2. In-tree `dsh/client/<dir>/lib` when `dir` is in `lib-manifest.json`
 * 3. Host-asar for allowlisted dirs only (see policy module)
 * 4. Host HTTP door (`payload.baseUrl`)
 *
 * ## Hard guards — do not weaken without an explicit follow-up change
 * - In-tree packages never silently switch to asar (IDE may carry patches).
 * - `ui-layout` / compose-shell never load from asar.
 * - No implicit “try every package from asar”; allowlist only.
 * - `DSH_IDE_HOST_ASAR=0` forces in-tree + Host HTTP (kill switch).
 * - Missing borrow env ⇒ host-asar is inert (same as in-tree-only).
 *
 * ## Env ownership
 * This is `common/` — never read a free `process` binding (sandbox renderer has
 * none). Callers in `electron-browser` must pass sandbox `process.env` from
 * `base/parts/sandbox/electron-browser/globals.js`.
 *
 * Prefer promoting a package into `dsh/client` via `build-dsh-client.mjs` over
 * adding it to the host-asar allowlist when the IDE needs to edit it.
 */

export type DshClientAssetSource = 'in-tree' | 'hybrid';

/**
 * Effective asset source for the given env map (borrow / kill-switch).
 * @param env - renderer: sandbox `process.env`; tests: explicit fixture.
 */
export function resolveDshClientAssetSource(env: NodeJS.Dict<string>): DshClientAssetSource {
	if (env['DSH_IDE_HOST_ASAR'] === '0') {
		return 'in-tree';
	}
	const clientModules = env['DSH_IDE_BORROWED_CLIENT_MODULES'];
	const asar = env['DSH_IDE_BORROWED_ASAR'];
	if ((typeof clientModules === 'string' && clientModules.length > 0)
		|| (typeof asar === 'string' && asar.length > 0)) {
		return 'hybrid';
	}
	return 'in-tree';
}
