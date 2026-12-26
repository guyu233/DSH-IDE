import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Environment rows naming the Session's folders: its main folder and, behind it, the Workspace's other folders. */
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { IconFolderCloseRegular, IconWarningTriangleOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { abbreviateHomePath, pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path';
import css from './ProjectRow.module.css';
// The badges of the panel: the count beside an activity title, and the attention tone.
import panel from './SessionPanel.module.css';
const ROOT = /^(?:[/\\]|[A-Za-z]:[/\\])$/;
/** Tooltip label keys: the folder's role, then whether the Host reported it unavailable. */
const TOOLTIP = {
    main: { available: 'project.label', unavailable: 'project.unavailable' },
    other: { available: 'folder.label', unavailable: 'folder.unavailable' },
};
/** Split a folder's path into its name and parent folder, abbreviating the Host account home. */
function folderOf(path, home) {
    const shown = abbreviateHomePath(path, home);
    const { directory, name } = pathPartsOf(shown);
    return { shown, name, parent: ROOT.test(directory) ? directory : directory.replace(/[/\\]+$/, '') };
}
/** The folder glyph, or the warning triangle of a folder the Host does not have now. */
function FolderIcon({ unavailable }) {
    return (_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: unavailable ? _jsx(IconWarningTriangleOutlineRegular, { size: 16 }) : _jsx(IconFolderCloseRegular, { size: 16 }) }));
}
/** The badge of an unavailable folder, which takes the place of its parent folder. */
function UnavailableBadge({ id, t }) {
    return _jsx("span", { id: id, className: `${panel.badge} ${panel.badgeAttention} ${css.badge}`, "data-folder-badge": "unavailable", children: t('folder.unavailableTag') });
}
/**
 * One folder as its name followed by its parent folder, with its label and full path in the tooltip. An
 * unavailable folder shows a badge in place of the parent folder. The row and its More button open the directory
 * context menu of this folder.
 */
function FolderRow({ sessionId, path, home, main, last, unavailable, useContextMenu, renderFactorySlot, t }) {
    const { getTriggerProps } = useContextMenu();
    const { shown, name, parent } = folderOf(path, home);
    const target = { kind: 'directory', value: { sessionId, path } };
    const kind = main ? { 'data-session-panel-project': '' } : { 'data-session-panel-folder': '' };
    const className = [main ? undefined : css.child, last ? css.last : undefined, unavailable ? css.gone : undefined]
        .filter(part => part !== undefined).join(' ');
    return (_jsxs("div", { ...getTriggerProps(target), ...kind, className: className === '' ? undefined : className, "data-session-panel-row": "", "data-unavailable": unavailable ? '' : undefined, children: [_jsxs("span", { "data-row-part": "body", children: [_jsx(FolderIcon, { unavailable: unavailable }), _jsx("span", { "data-row-part": "content", children: _jsx(Tooltip, { label: `${t(TOOLTIP[main ? 'main' : 'other'][unavailable ? 'unavailable' : 'available'])}\n${shown}`, side: "left", delayMs: 500, children: _jsxs("span", { className: unavailable ? `${css.folder} ${css.counted}` : css.folder, tabIndex: 0, children: [_jsx("span", { className: css.name, children: name }), unavailable
                                        ? _jsx(UnavailableBadge, { t: t })
                                        : parent !== '' && _jsx("span", { className: css.parent, children: parent })] }) }) })] }), _jsx("span", { "data-row-part": "menu", children: renderFactorySlot('contextMenu.button', { target, label: main ? t('project.actions') : t('folder.actions', { name }) }) })] }));
}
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
export function ProjectRow({ sessionId, useProjection, useWorkspaces, useSessions, useHost, useEnvironments, useUnavailableDirectories, useRemoteAccess, useContextMenu, renderFactorySlot, checkFolders, t, }) {
    const createdIn = useSessions(snapshot => snapshot.byId[sessionId]?.cwd);
    const current = useProjection('workingDirectory');
    const workspacePath = useWorkspaces(snapshot => snapshot.items.find(item => item.sessionIds.includes(sessionId))?.path);
    const environmentId = useWorkspaces(snapshot => snapshot.items.find(item => item.sessionIds.includes(sessionId))?.defaultEnvironmentId);
    // A directory is the only resource kind; another kind fails the `path` reads below at compile time.
    const resources = useEnvironments(list => list.find(row => row.environmentId === environmentId)?.resources);
    const home = useHost(facts => facts.home);
    const unavailable = useUnavailableDirectories(paths => paths);
    // The check names no Workspace, so the Host decides it on the global resource.
    const mayCheckFolders = useRemoteAccess('workspace/checkResources');
    const { getTriggerProps } = useContextMenu();
    /** What the reader last chose by pressing the row; null until the first press. */
    const [chosen, setChosen] = useState(null);
    const tagId = useId();
    const path = createdIn ?? current ?? workspacePath;
    /** The folders the rows show: the main folder, then the environment's other folders in their order. */
    const folders = useMemo(() => path === undefined
        ? []
        : [{ kind: 'dir', path }, ...(resources ?? []).filter(resource => resource.path !== path)], [path, resources]);
    useEffect(() => {
        if (!mayCheckFolders || folders.length === 0)
            return undefined;
        const check = () => { checkFolders(folders); };
        check();
        window.addEventListener('focus', check);
        return () => { window.removeEventListener('focus', check); };
    }, [checkFolders, folders, mayCheckFolders]);
    const others = folders.slice(1);
    const unavailableOthers = others.filter(resource => unavailable.has(resource.path)).length;
    const expanded = chosen ?? unavailableOthers > 0;
    const toggle = useCallback(() => { setChosen(!expanded); }, [expanded]);
    if (path === undefined)
        return null;
    const row = { sessionId, home, useContextMenu, renderFactorySlot, t };
    const mainUnavailable = unavailable.has(path);
    if (others.length === 0)
        return _jsx(FolderRow, { ...row, path: path, main: true, last: false, unavailable: mainUnavailable });
    const { shown, name } = folderOf(path, home);
    const label = unavailableOthers > 0
        ? t('project.moreUnavailable', { name, count: others.length, unavailable: unavailableOthers })
        : t('project.more', { name, count: others.length });
    const target = { kind: 'directory', value: { sessionId, path } };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { ...getTriggerProps(target, { tabIndex: -1 }), className: mainUnavailable ? css.gone : undefined, "data-session-panel-row": "", "data-session-panel-project": "", "data-unavailable": mainUnavailable ? '' : undefined, children: [_jsx(Tooltip, { label: `${t(TOOLTIP.main[mainUnavailable ? 'unavailable' : 'available'])}\n${shown}`, side: "left", delayMs: 500, children: _jsxs("button", { type: "button", "data-row-part": "body", "aria-expanded": expanded, "aria-label": label, "aria-describedby": mainUnavailable ? tagId : undefined, onClick: toggle, children: [_jsx(FolderIcon, { unavailable: mainUnavailable }), _jsx("span", { "data-row-part": "content", children: _jsxs("span", { className: `${css.folder} ${css.counted}`, children: [_jsx("span", { className: css.name, children: name }), mainUnavailable && _jsx(UnavailableBadge, { id: tagId, t: t }), _jsxs("span", { className: `${panel.badge} ${unavailableOthers > 0 ? panel.badgeAttention : panel.badgeTotal} ${css.badge}`, "data-folder-badge": "count", "data-attention": unavailableOthers > 0 ? '' : undefined, children: ["+", others.length] })] }) })] }) }), _jsx("span", { "data-row-part": "menu", children: renderFactorySlot('contextMenu.button', { target, label: t('project.actions') }) })] }), expanded && others.map((resource, index) => (_jsx(FolderRow, { ...row, path: resource.path, main: false, last: index === others.length - 1, unavailable: unavailable.has(resource.path) }, resource.path)))] }));
}
//# sourceMappingURL=ProjectRow.js.map