/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Width policy constants for the embedded DSH host box.
 *
 * WB-Q4/Q13: the inner columns (sidebar | conversation | rightbar) are owned
 * by the official ui-layout AppFrame and its own `columns.ts` solve against
 * the real host box. The Workbench no longer computes a second, in-pane split
 * or widens the Auxiliary Bar on its behalf. Only the single-source AuxBar
 * minimum width floor and the ViewPane orientation-aware body floor remain.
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

/**
 * Narrow-window accommodation (fresh-profile CDP finding): the AuxBar floor
 * (360) plus the stock primary sidebar floor (170) plus the activity bar (48)
 * leave the editor column only ~2px at a 600px window. Below these main
 * container widths the primary sidebar is collapsed automatically so the
 * editor column (rightbar / settings tabs) keeps a usable width; the hide
 * hysteresis avoids flapping around the threshold.
 */
export const DSH_NARROW_SIDEBAR_HIDE_WIDTH = 820;

/** Width above which a sidebar collapsed by the narrow-window rule is restored. */
export const DSH_NARROW_SIDEBAR_SHOW_WIDTH = 880;
