/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH startup intent for `window.restoreWindows`.
 *
 * Cursor parity: the product preference ("open the editor / the app / the last
 * closed window") is a **restore policy**, not a window-launch flag — the last
 * active window decides what comes back. The launcher therefore only speaks an
 * intent (`--dsh-restore-windows`), and the window layer decides which windows
 * to restore, with this precedence:
 *
 *   1. the user's explicit `window.restoreWindows`  (never silently overridden)
 *   2. the launcher intent (`--dsh-restore-windows`)
 *   3. stock default (`all`)
 */

export type DshRestoreWindowsMode = 'preserve' | 'all' | 'folders' | 'one' | 'none';

export const DSH_RESTORE_WINDOWS_MODES: readonly DshRestoreWindowsMode[] = ['preserve', 'all', 'folders', 'one', 'none'];

export function isDshRestoreWindowsMode(value: unknown): value is DshRestoreWindowsMode {
	return typeof value === 'string' && (DSH_RESTORE_WINDOWS_MODES as readonly string[]).includes(value);
}

/**
 * Read the launcher intent out of parsed argv. Unknown or empty values are
 * ignored (the stock default applies) — a bad flag must never break startup.
 */
export function readDshRestoreIntent(args: object | undefined): DshRestoreWindowsMode | undefined {
	const raw = args ? Reflect.get(args, 'dsh-restore-windows') : undefined;
	return isDshRestoreWindowsMode(raw) ? raw : undefined;
}
