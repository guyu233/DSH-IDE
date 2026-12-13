/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/** Command: open official DSH rightbar as an editor tab (Settings-style). */
export const DSH_OPEN_SIDEBAR_COMMAND_ID = 'dsh.openSidebar';

/** Editor pane / input id (historical name; hosts `rightbar`, not left session list). */
export const DSH_SIDEBAR_EDITOR_ID = 'workbench.editor.dshSidebar';

/** Custom scheme for per-tool rightbar resources (`dsh-sidebar://rightbar/<kind>`). */
export const DSH_SIDEBAR_SCHEME = 'dsh-sidebar';

/** Default tool kind for Start / reveal (guide page). */
export const DSH_RIGHTBAR_GUIDE_KIND = 'guide';

/** CustomEvent: open/focus Start (`guide`) as an IDE tab. */
export const DSH_REVEAL_RIGHTBAR_EVENT = 'dsh-ide:reveal-rightbar';

/** CustomEvent: close every rightbar IDE tab (no tool left to host). */
export const DSH_CLOSE_RIGHTBAR_EVENT = 'dsh-ide:close-rightbar';

/**
 * CustomEvent: client → IDE — open/focus a per-tool IDE tab.
 * detail: `{ kind: string, title?: string }`
 */
export const DSH_RIGHTBAR_OPEN_EVENT = 'dsh-ide:rightbar-open';

/**
 * CustomEvent: client → IDE — close the IDE tab for one tool kind.
 * detail: `{ kind: string }`
 */
export const DSH_RIGHTBAR_CLOSE_EVENT = 'dsh-ide:rightbar-close';

/**
 * CustomEvent: IDE → client — focus the dockkit page for the active IDE tab.
 * detail: `{ kind: string }`
 */
export const DSH_RIGHTBAR_FOCUS_EVENT = 'dsh-ide:rightbar-focus';

/**
 * CustomEvent: IDE → client — IDE tab closed; close matching dockkit tab(s).
 * detail: `{ kind: string }`
 */
export const DSH_RIGHTBAR_DISPOSE_EVENT = 'dsh-ide:rightbar-dispose';

/**
 * CustomEvent: editor-tab CanvasHost became active / inactive.
 * detail: `{ active: boolean }` — ui-sidebar-right expands/collapses to match.
 */
export const DSH_RIGHTBAR_HOST_EVENT = 'dsh-ide:rightbar-host';
