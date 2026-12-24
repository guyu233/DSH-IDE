/**
 * The first row of the Environment section: the environment of the Workspace
 * that lists the Session, named by that Workspace's title, with a button that
 * opens its Edit workspace dialog for a reader who may rename the Workspace.
 */
import { type ReactNode } from 'react';
import type { ProjectEnvironmentRowProps } from './slots.ts';
/**
 * Render the environment row of the Workspace that lists the Session.
 * @param props - the Session, the Workspace list and access hooks, the dialog request, and copy.
 * @returns the row, or null while no Workspace lists the Session.
 */
export declare function ProjectEnvironmentRow({ sessionId, useWorkspaces, useWorkspaceAccess, editProject, t, }: ProjectEnvironmentRowProps): ReactNode;
//# sourceMappingURL=ProjectEnvironmentRow.d.ts.map