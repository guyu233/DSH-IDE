/**
 * Single source for "where am I in the repository".
 *
 * Before R-06 every consumer derived the repo root by counting `..` from its own
 * location, which hard-codes the plugin directory's depth (it sat one level under
 * the repo root). Moving the plugin to `packages/host` breaks every one of those
 * counts at once, and `git grep dsh-ide-plugin` cannot find them — none of them
 * mention the directory name.
 *
 * Three shapes existed, and they are NOT interchangeable:
 *
 *   A. `join(here, '..', '..')` from a file in `<plugin>/scripts/`
 *      → repo root, assuming `<plugin>` is depth 1.
 *   B. `join(root, '..')` from a file in `<plugin>/scripts/`
 *      → the plugin root itself (depth 0). Unaffected by depth changes of the
 *        plugin as long as the file stays inside it.
 *   C. `join(pluginRoot, '..')`
 *      → repo root, assuming `pluginRoot` is depth 1.
 *
 * Only A and C are depth-sensitive. This module replaces both: it locates itself
 * by walking up until it sees the repository marker, so it survives the move and
 * any future move. B stays as-is (it is a relative step *within* the plugin).
 *
 * Resolution order:
 *   1. `DSH_IDE_REPO_ROOT` (explicit override; used by probes that copy the
 *      plugin into a throwaway fixture, where the marker walk would be wrong).
 *   2. marker walk: the nearest ancestor containing both `pnpm-workspace.yaml`
 *      and `.git`.
 *
 * `pluginRoot` is derived FROM the repo root, not by counting `..`, so it keeps
 * pointing at wherever the plugin actually lives (`dsh-ide-plugin` before R-06,
 * `packages/host` after).
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Directories, relative to the repo root, that may hold the Host plugin. */
const PLUGIN_CANDIDATES = ['packages/host', 'dsh-ide-plugin']

function looksLikeRepo(dir) {
	return existsSync(join(dir, 'pnpm-workspace.yaml')) && existsSync(join(dir, '.git'))
}

/** Walk up from `start` to the nearest repository root. */
function findRepoRoot(start) {
	let dir = start
	for (;;) {
		if (looksLikeRepo(dir)) return dir
		const parent = dirname(dir)
		if (parent === dir) return null
		dir = parent
	}
}

/** Repository root, or `null` when this file is not inside a checkout. */
export const repoRoot = (() => {
	const override = process.env.DSH_IDE_REPO_ROOT
	if (typeof override === 'string' && override.trim() !== '') return override.trim()
	return findRepoRoot(dirname(fileURLToPath(import.meta.url)))
})()

/** Host plugin root (`packages/host` after R-06, `dsh-ide-plugin` before). */
export const pluginRoot = (() => {
	if (repoRoot === null) return null
	for (const candidate of PLUGIN_CANDIDATES) {
		const dir = join(repoRoot, candidate)
		if (existsSync(join(dir, 'package.json'))) return dir
	}
	return null
})()
