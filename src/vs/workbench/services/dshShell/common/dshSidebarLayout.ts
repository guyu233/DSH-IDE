/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Pure width policy for the DSH dual-canvas Auxiliary Bar.
 *
 * The conversation and its sidebar live in one Auxiliary Bar. Both columns have
 * hard minimums, so the policy is a small decision table instead of scattered
 * if-statements: it must never leave a column below its minimum, never trap the
 * user in a hidden sidebar, and always recover when the window grows again.
 */

/** Narrowest usable conversation column inside the Auxiliary Bar. */
export const DSH_CHAT_MIN_WIDTH = 420;

/** Chat 420 + sidebar 240 minimum. */
export const DSH_SIDE_BY_SIDE_MIN_WIDTH = 660;

/** Width the Auxiliary Bar keeps for the activity bar and a small editor column. */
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
	/** Widen the part to {@link DSH_CHAT_MIN_WIDTH}. */
	| 'grow-chat'
	/** Widen the part to {@link DSH_SIDE_BY_SIDE_MIN_WIDTH}. */
	| 'grow-side-by-side'
	/** Show the sidebar because there is room and the user did not hide it. */
	| 'show-sidebar'
	/** Hide the sidebar because both columns no longer fit. */
	| 'hide-sidebar'
	/** Swap mode ended: restore the conversation and go side-by-side. */
	| 'swap-to-chat';

export function resolveDshSidebarLayout(input: IDshSidebarLayoutInput): DshSidebarLayoutAction {
	const { available, width, sidebarVisible, userHidden, swapped } = input;

	// Chat alone must stay usable even when an old layout stored a narrow part.
	if (width > 0 && width < DSH_CHAT_MIN_WIDTH) {
		return available >= DSH_CHAT_MIN_WIDTH && width < DSH_CHAT_MIN_WIDTH ? 'grow-chat' : 'none';
	}

	// Swap mode owns visibility; only a window that can host both columns ends it.
	if (swapped) {
		return available >= DSH_SIDE_BY_SIDE_MIN_WIDTH ? 'swap-to-chat' : 'none';
	}

	if (width < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
		// Room exists in the window but the part is still narrow: widen once.
		if (!sidebarVisible && !userHidden && available >= DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			return 'grow-side-by-side';
		}
		if (!sidebarVisible) {
			return 'none';
		}
		// A visible sidebar may be user-opened; give the pair room instead of
		// hiding it again (no visibility trap).
		if (available >= DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			return 'grow-side-by-side';
		}
		return 'hide-sidebar';
	}

	if (!sidebarVisible && !userHidden) {
		return 'show-sidebar';
	}
	return 'none';
}
