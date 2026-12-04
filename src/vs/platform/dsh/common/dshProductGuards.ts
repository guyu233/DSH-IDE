/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Product-level kill switches for DSH-IDE.
 *
 * Stock VS Code entrypoints (app.ts, windowsMainService, nativeHost, launch,
 * Jump List, onboarding, layout, titlebar) must call these instead of
 * scattering one-off comments.
 */

/** Agents / sessions window is not a product surface in DSH-IDE. */
export const DSH_AGENTS_WINDOW_DISABLED = true;

/**
 * Stock VS Code Chat Editor / IChatWidget sessions are not a product surface.
 * All open/new/move chat entrypoints must reveal DSH Conversation instead.
 * (Accounts + VS Code Settings remain dual by product requirement.)
 */
export const DSH_STOCK_CHAT_EDITOR_DISABLED = true;

/** Modern UI floating panels are the only chrome; classic layout is abandoned. */
export const DSH_FORCE_MODERN_UI = true;

/**
 * Hide the Manage/Settings gear in activity bar + titlebar.
 * GlobalActivity menu items remain reachable from the accounts context menu.
 */
export const DSH_HIDE_MANAGE_ACTIVITY = true;

/** Deep link used by Harness desktop to focus the primary window. */
export const DSH_DESKTOP_OPEN_URL = 'dsh://open';

export interface IDshAgentsWindowLogger {
	error(message: string, ...args: unknown[]): void;
}

/**
 * Log and refuse Agents-window entry. Returns true when the caller should abort.
 * Stock call sites: `if (refuseAgentsWindow(log, 'site')) { return … }`.
 */
export function refuseAgentsWindow(log: IDshAgentsWindowLogger, site: string): boolean {
	if (!DSH_AGENTS_WINDOW_DISABLED) {
		return false;
	}
	log.error(`[dsh] Agents window disabled (${site})`);
	return true;
}
