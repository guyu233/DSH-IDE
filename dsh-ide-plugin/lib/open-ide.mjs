/**
 * Cursor-shaped IDE open decision (Z3t / openIde).
 *
 * Same product constraints as Cursor's Agents → Editor button, adapted to a
 * separate IDE process bound to this Door:
 *
 *   - no live IDE          → cold start (GUI), open `path` when given
 *   - live + no path       → focus primary only (CLI, no folder argv)
 *   - live + same folder   → focus only (do not re-open the folder)
 *   - live + other folder  → CLI handoff with folder (VS Code single-instance
 *                            open/focus that workspace)
 *
 * Paths are compared after normalizeIdePath (absolute, strip trailing sep,
 * case-fold on win32).
 */

import { isAbsolute, resolve } from 'node:path'

/**
 * @param {string | null | undefined} path
 * @returns {string | null}
 */
export function normalizeIdePath(path) {
	if (typeof path !== 'string') return null
	const trimmed = path.trim()
	if (!trimmed) return null
	let out = trimmed
	try {
		if (isAbsolute(out)) out = resolve(out)
	} catch {
		return null
	}
	out = out.replace(/[\\/]+$/, '')
	if (process.platform === 'win32') {
		out = out.toLowerCase()
	}
	return out.length > 0 ? out : null
}

/**
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 */
export function sameIdePath(a, b) {
	const na = normalizeIdePath(a)
	const nb = normalizeIdePath(b)
	return na !== null && nb !== null && na === nb
}

/**
 * @param {string | null | undefined} path
 * @param {Iterable<string | null | undefined>} folders
 */
export function pathInIdeFolders(path, folders) {
	const want = normalizeIdePath(path)
	if (want === null) return false
	for (const folder of folders ?? []) {
		if (normalizeIdePath(folder) === want) return true
	}
	return false
}

/**
 * @param {{
 *   live: boolean,
 *   path?: string | null,
 *   ideFolders?: Iterable<string | null | undefined>,
 * }} input
 * @returns {{ kind: 'cold' | 'focus' | 'open-folder', path: string | null }}
 */
/**
 * Live + pathless focus requests without an explicit user focus should be a
 * quiet ack (no OS focus / no Door launch). Host/web polls hit this often.
 */
export function shouldQuietLiveFocus({ live, kind, forceFocus = false }) {
	return !!live && kind === 'focus' && forceFocus !== true
}

export function decideOpenIde({ live, path = null, ideFolders = [] }) {
	const requested = typeof path === 'string' && path.trim() ? path.trim() : null

	if (!live) {
		return { kind: 'cold', path: requested }
	}

	if (!requested) {
		return { kind: 'focus', path: null }
	}

	if (pathInIdeFolders(requested, ideFolders)) {
		return { kind: 'focus', path: requested }
	}

	return { kind: 'open-folder', path: requested }
}

/**
 * Single-workspace identity (Cursor-shaped): the IDE window's folders[0] is the
 * sidebar/session default cwd. This is **not** a filesystem jail — absolute
 * paths outside that folder remain readable via @/tools.
 *
 * @param {string | null | undefined} workspacePath - a DSH Workspace row path
 * @param {string | null | undefined} ideWorkspace - live `__DSH_IDE__.getWorkspace()`
 * @returns {boolean} whether the row should appear in the IDE sidebar
 */
export function shouldShowWorkspaceInIdeBrowser(workspacePath, ideWorkspace) {
	const ide = normalizeIdePath(ideWorkspace)
	if (ide === null) return true // Desktop / no projection → show all
	return sameIdePath(workspacePath, ide)
}

/**
 * @param {string | null | undefined} path
 * @param {string | null | undefined} ideWorkspace
 * @returns {boolean} true when IDE has projected a folder and `path` is outside it
 */
export function isOutsideIdeWorkspace(path, ideWorkspace) {
	const ide = normalizeIdePath(ideWorkspace)
	const want = normalizeIdePath(path)
	if (ide === null || want === null) return false
	return want !== ide && !want.startsWith(`${ide}/`) && !want.startsWith(`${ide}\\`)
}
