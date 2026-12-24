/** Environment rows naming the Session's folders: its main folder and, behind it, the Workspace's other folders. */
import { type ReactNode } from 'react';
import type { ProjectRowProps } from './slots.ts';
/**
 * Render the Session's main folder and, behind it, the other folders of its Workspace. The main folder is the
 * directory the Session was created in, so a Session that moved to a worktree still names the folder it started
 * from. While the Session list does not hold the Session, the row names the current working directory, else the
 * Workspace that lists the Session. Paths under the Host account home start with `~`.
 *
 * The other folders are the resources of the Workspace's saved environment apart from the main folder. Without
 * any, the row reads as the folder's name and parent folder. With some, it reads as the name and their count in
 * a badge, and the row is a button that lists them as rows on a tree line under it. Every row opens the
 * directory context menu of its own folder.
 *
 * A folder the Host reported unavailable, missing or not a folder, shows the warning triangle and a badge in
 * place of its parent folder. While one of the other folders is unavailable, the count's badge takes the
 * attention tone and the button's name says how many are. The Host watches no folder: a reader who may call
 * `workspace/checkResources` asks about the shown folders as the rows mount, when the list changes, and whenever
 * the window comes back to the front.
 *
 * Until the reader presses the row, the list is open exactly while one of the other folders is unavailable, so
 * an answer that arrives after the rows mounted opens it and a folder that returns closes it. From the first
 * press the reader's choice holds until the rows mount anew.
 * @param props - Session values, the working directory projection, the list and environment hooks, Host facts, menu bindings, and copy.
 * @returns the rows, or null before the Session's directory is known.
 */
export declare function ProjectRow({ sessionId, useProjection, useWorkspaces, useSessions, useHost, useEnvironments, useUnavailableDirectories, useRemoteAccess, useContextMenu, renderFactorySlot, checkFolders, t, }: ProjectRowProps): ReactNode;
//# sourceMappingURL=ProjectRow.d.ts.map