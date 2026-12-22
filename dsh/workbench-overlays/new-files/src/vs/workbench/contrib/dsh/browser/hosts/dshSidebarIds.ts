/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/** Command: open the rightbar guide tab (F1 + product keybinding). */
export const DSH_OPEN_SIDEBAR_COMMAND_ID = 'dsh.openSidebar';

/** Editor pane / input id (historical name; hosts the rightbar editor tabs). */
export const DSH_SIDEBAR_EDITOR_ID = 'workbench.editor.dshSidebar';

/** Custom scheme for per-tool rightbar resources (`dsh-sidebar://rightbar/<kind>`). */
export const DSH_SIDEBAR_SCHEME = 'dsh-sidebar';

/** Default tool kind for Start / reveal (guide page). */
export const DSH_RIGHTBAR_GUIDE_KIND = 'guide';