/**
 * L2 open decision (cold / focus / open-folder).
 *
 * Intent is carried on the wire:
 *   - focus: true  → user/menu bring-to-front
 *   - focus: false → ensure-running only (no OS focus steal)
 *
 * No Host-side folder memory: live + path ⇒ open-folder; VS Code CLI
 * single-instance absorbs a duplicate open of the same folder.
 * Page-half same-workspace focus lives in catalog `launchBodyForPath`.
 */

/**
 * Ensure-running (no user focus): live IDE + focus decision + focus!==true.
 */
export function isEnsureOnlyFocus({ live, kind, forceFocus = false }) {
	return !!live && kind === 'focus' && forceFocus !== true
}

/**
 * @param {{
 *   live: boolean,
 *   path?: string | null,
 * }} input
 * @returns {{ kind: 'cold' | 'focus' | 'open-folder', path: string | null }}
 */
export function decideOpenIde({ live, path = null }) {
	const requested = typeof path === 'string' && path.trim() ? path.trim() : null

	if (!live) {
		return { kind: 'cold', path: requested }
	}

	if (!requested) {
		return { kind: 'focus', path: null }
	}

	return { kind: 'open-folder', path: requested }
}
