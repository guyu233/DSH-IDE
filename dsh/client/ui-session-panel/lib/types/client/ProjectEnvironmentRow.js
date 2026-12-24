import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The first row of the Environment section: the environment of the Workspace
 * that lists the Session, named by that Workspace's title, with a button that
 * opens its Edit workspace dialog for a reader who may rename the Workspace.
 */
import { useCallback } from 'react';
import { IconCubeOutlineRegular, IconSettingsOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace';
import css from './ProjectEnvironmentRow.module.css';
/** The row of one Workspace; its button renders only while the reader may rename that Workspace. */
function EnvironmentRow({ workspaceId, title, useWorkspaceAccess, editProject, t }) {
    const editable = useWorkspaceAccess(workspaceId, 'workspace/rename');
    const edit = useCallback(() => { editProject(workspaceId); }, [editProject, workspaceId]);
    const name = workspaceDisplayTitle(title, t('workspace.defaultName'));
    return (_jsxs("div", { "data-session-panel-row": "", "data-session-panel-environment": "", children: [_jsxs("span", { "data-row-part": "body", children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: _jsx(IconCubeOutlineRegular, { size: 16 }) }), _jsx("span", { "data-row-part": "content", children: _jsx(Tooltip, { label: `${t('environment.label')}\n${name}`, side: "left", delayMs: 500, children: _jsx("span", { tabIndex: 0, children: name }) }) })] }), editable && (_jsx("span", { "data-row-part": "menu", className: css.action, children: _jsx(Tooltip, { label: t('project.edit'), side: "bottom", align: "end", delayMs: 500, portal: true, children: _jsx("button", { type: "button", "aria-label": t('project.edit'), onClick: edit, children: _jsx(IconSettingsOutlineRegular, { size: 16 }) }) }) }))] }));
}
/**
 * Render the environment row of the Workspace that lists the Session.
 * @param props - the Session, the Workspace list and access hooks, the dialog request, and copy.
 * @returns the row, or null while no Workspace lists the Session.
 */
export function ProjectEnvironmentRow({ sessionId, useWorkspaces, useWorkspaceAccess, editProject, t, }) {
    const workspaceId = useWorkspaces(snapshot => snapshot.items.find(item => item.sessionIds.includes(sessionId))?.workspaceId);
    const title = useWorkspaces(snapshot => snapshot.items.find(item => item.sessionIds.includes(sessionId))?.title);
    if (workspaceId === undefined || title === undefined)
        return null;
    return _jsx(EnvironmentRow, { workspaceId: workspaceId, title: title, useWorkspaceAccess: useWorkspaceAccess, editProject: editProject, t: t });
}
//# sourceMappingURL=ProjectEnvironmentRow.js.map