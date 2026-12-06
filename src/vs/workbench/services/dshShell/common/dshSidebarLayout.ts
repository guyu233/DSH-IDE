/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Pure width policy for the DSH dual-canvas Auxiliary Bar.
 *
 * Mirrors stock ChatViewPane sessions linkage *feel* (not its DOM):
 * - protect the conversation column;
 * - shrink the session sidebar first as the AuxBar narrows;
 * - flip to "sidebar hidden" below the side-by-side band (stock flips to stacked);
 * - never yank the AuxBar sash back to a fixed width after a user drag;
 * - snap-hide when the inner sash drags the sidebar below half its comfortable min.
 *
 * Product side-by-side floor stays 660 (= chat 360 + sessions default 300), matching
 * quality docs / launch hygiene. Stock's analogous band is 600 (= 300 + 300).
 */

/** Narrowest usable conversation column inside the Auxiliary Bar. */
export const DSH_CHAT_MIN_WIDTH = 360;

/** Comfortable session-sidebar floor while side-by-side (stock sessions min = 200). */
export const DSH_SIDEBAR_MIN_WIDTH = 200;

/** Preferred session-sidebar width when there is room (stock default = 300). */
export const DSH_SIDEBAR_DEFAULT_WIDTH = 300;

/**
 * Inner-sash snap threshold: drag the session column below this → hide it
 * (stock: half of sessions min = 100).
 */
export const DSH_SIDEBAR_SNAP_WIDTH = DSH_SIDEBAR_MIN_WIDTH / 2;

/** Chat min + preferred sidebar — below this, hide the session column. */
export const DSH_SIDE_BY_SIDE_MIN_WIDTH = DSH_CHAT_MIN_WIDTH + DSH_SIDEBAR_DEFAULT_WIDTH; // 660

/**
 * Re-show hysteresis above the hide floor so AuxBar sash drag near the edge
 * does not flap the session pane (stock uses a hard 600 cut inside one pane;
 * dual ViewPanes need a band).
 */
export const DSH_SIDE_BY_SIDE_SHOW_WIDTH = DSH_SIDE_BY_SIDE_MIN_WIDTH + 40; // 700

/** Width reserved for activity bar + a small editor column when auto-opening. */
export const DSH_AVAILABLE_RESERVE = 480;

export interface IDshSidebarLayoutInput {
	/** Window width minus {@link DSH_AVAILABLE_RESERVE}, clamped at zero. */
	readonly available: number;
	/** Measured Auxiliary Bar width; 0 when the part is hidden or unmeasured. */
	readonly width: number;
	readonly sidebarVisible: boolean;
	/** The user closed the sidebar while there was room for both columns. */
	readonly userHidden: boolean;
	/** Narrow swap mode: the sidebar replaced the conversation. */
	readonly swapped: boolean;
}

export type DshSidebarLayoutAction =
	/** Nothing to do. */
	| 'none'
	/** Widen the part to {@link DSH_CHAT_MIN_WIDTH} (conversation alone). */
	| 'grow-chat'
	/** Show the sidebar because there is room and the user did not hide it. */
	| 'show-sidebar'
	/** Hide the sidebar because both columns no longer fit. */
	| 'hide-sidebar'
	/** Swap mode ended: restore the conversation and go side-by-side. */
	| 'swap-to-chat';

/**
 * Stock-style effective session column width while side-by-side:
 * never below the comfortable min, never so wide that chat would drop below
 * {@link DSH_CHAT_MIN_WIDTH}.
 */
export function computeDshSideBySideSidebarWidth(
	containerWidth: number,
	preferredWidth: number = DSH_SIDEBAR_DEFAULT_WIDTH,
): number {
	return Math.max(
		DSH_SIDEBAR_MIN_WIDTH,
		Math.min(preferredWidth, containerWidth - DSH_CHAT_MIN_WIDTH),
	);
}

/**
 * Decide the next layout action.
 *
 * Intentionally has no `grow-side-by-side`: auto-writing the Auxiliary Bar back
 * to a fixed width after a sash drag is what made the DSH container "snap"
 * on release. Opening the sidebar wide enough is the toggle/command's job.
 */
export function resolveDshSidebarLayout(input: IDshSidebarLayoutInput): DshSidebarLayoutAction {
	const { available, width, sidebarVisible, userHidden, swapped } = input;

	// Chat alone must stay usable even when an old layout stored a narrow part.
	if (width > 0 && width < DSH_CHAT_MIN_WIDTH) {
		return available >= DSH_CHAT_MIN_WIDTH ? 'grow-chat' : 'none';
	}

	// Swap mode owns visibility; only a window that can host both columns ends it.
	if (swapped) {
		return available >= DSH_SIDE_BY_SIDE_MIN_WIDTH ? 'swap-to-chat' : 'none';
	}

	if (sidebarVisible) {
		// Hide with the product floor; do not yank the sash wider.
		if (width < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			return 'hide-sidebar';
		}
		return 'none';
	}

	// Show only after clearing the hysteresis band (unless the user hid it).
	if (!userHidden && width >= DSH_SIDE_BY_SIDE_SHOW_WIDTH) {
		return 'show-sidebar';
	}
	return 'none';
}
