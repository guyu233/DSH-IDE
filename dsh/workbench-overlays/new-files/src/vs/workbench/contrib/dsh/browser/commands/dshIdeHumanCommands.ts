/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Human-UI command ids for DSH client → IDE handoff (same window as Browser).
 * Registered once on {@link DshCapabilitiesContribution} so openFile / showDiff
 * share the same {@link DshCapabilityHandlers} instance as model `ide.*` inbox tools.
 */

/** Open a workspace file in the IDE editor (path / line / column). */
export const DSH_IDE_OPEN_FILE_COMMAND_ID = 'dsh.ide.openFile';
/** Open a proposed / turn diff in the IDE DiffEditor. */
export const DSH_IDE_SHOW_DIFF_COMMAND_ID = 'dsh.ide.showDiff';
/** Create a new stock Terminal (optional `{ cwd }`). */
export const DSH_IDE_NEW_TERMINAL_COMMAND_ID = 'dsh.ide.newTerminal';
/** Open a URL in the Workbench native browser editor. */
export const DSH_IDE_OPEN_BROWSER_COMMAND_ID = 'dsh.ide.openBrowser';
/**
 * Report the filesystem kind of one absolute path (`file` / `folder` / `missing`).
 *
 * The DSH composer's drop bridge cannot infer a directory from an Explorer
 * `file:` URI — those carry no trailing slash — so a folder arrived labelled as a
 * file and painted the file glyph (IDE-DEF-23). This command is the stat probe it
 * needs; it answers synchronously so the drop handler can label the Chip before
 * the gesture ends.
 */
export const DSH_IDE_STAT_PATH_COMMAND_ID = 'dsh.ide.statPath';
