/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Pure width policy for the DSH single-pane AuxBar Chat host.
 *
 * Stock ChatViewPane sessions linkage *feel* (one pane, in-widget sash):
 * - protect the conversation column;
 * - shrink the session sidebar first as the AuxBar narrows;
 * - hide the session column below the side-by-side band (stock stacks; Host
 *   sidebar is not stacked-above-input, so DSH hides);
 * - never yank the AuxBar sash back to a fixed width after a user drag;
 * - snap-hide when the inner sash drags the sidebar below half its comfortable min.
 *
 * Product side-by-side floor stays 660 (= chat 360 + sessions default 300), matching
 * quality docs / launch hygiene. Stock's analogous band is 600 (= 300 + 300).
 */

/** Narrowest usable conversation column inside the Auxiliary Bar. */
export const DSH_CHAT_MIN_WIDTH = 360;

/**
 * Smallest usable conversation *height* in the vertical Auxiliary Bar.
 *
 * A ViewPane's `minimumBodySize` is measured along its layout axis: height for
 * the vertical AuxBar, width for a horizontal Panel. The conversation width
 * floor ({@link DSH_CHAT_MIN_WIDTH}) must NOT be reused as the body minimum, or
 * the vertical pane inherits a 360px minimum height and overflows its host at
 * short window heights (G14). Keep the height floor small so the pane shrinks
 * with the host; the transcript/composer scroll inside it. Matches stock's
 * vertical pane body default (120).
 */
export const DSH_CHAT_MIN_HEIGHT = 120;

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
 * does not flap the session column.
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
}

export type DshSidebarLayoutAction =
	/** Nothing to do. */
	| 'none'
	/** Widen the part to {@link DSH_CHAT_MIN_WIDTH} (conversation alone). */
	| 'grow-chat'
	/** Show the sidebar because there is room and the user did not hide it. */
	| 'show-sidebar'
	/** Hide the sidebar because both columns no longer fit. */
	| 'hide-sidebar';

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
 * Decide the next AuxBar-level layout action.
 *
 * Intentionally has no `grow-side-by-side`: auto-writing the Auxiliary Bar back
 * to a fixed width after a sash drag is what made the DSH container "snap"
 * on release. Opening the sidebar wide enough is the toggle/command's job.
 * In-pane column visibility is owned by `DshChatViewPane.layoutBody`.
 */
export function resolveDshSidebarLayout(input: IDshSidebarLayoutInput): DshSidebarLayoutAction {
	const { available, width, sidebarVisible, userHidden } = input;

	// Chat alone must stay usable even when an old layout stored a narrow part.
	if (width > 0 && width < DSH_CHAT_MIN_WIDTH) {
		return available >= DSH_CHAT_MIN_WIDTH ? 'grow-chat' : 'none';
	}

	if (sidebarVisible) {
		if (width < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			return 'hide-sidebar';
		}
		return 'none';
	}

	if (!userHidden && width >= DSH_SIDE_BY_SIDE_SHOW_WIDTH) {
		return 'show-sidebar';
	}
	return 'none';
}
