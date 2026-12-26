import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The `files` page: a file browser with no file chosen yet.
 *
 * Its header spans the page: the workspace root's path, the tree's reload,
 * the search-bar toggle, and the directory actions. The pane's navigator fills the page below it and
 * stays shown, so the page draws no navigator toggle; picking a file leaves this page as
 * it is and opens the file where the right Sidebar places it by default
 * (`FileNavigator`).
 */
import { resolveWorkingDirectory, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
import { useCallback, useEffect } from 'react';
import { IconPauseOutlineRegular, IconPlayOutlineRegular, IconRefreshOutlineRegular, IconSearchOutlineRegular, PathLabel, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './FilesBody.module.css';
/**
 * The `files` page body.
 * @param props - composed slot props.
 * @returns the header above the pane's navigator, or the workspace line.
 */
export function FilesBody(props) {
    const { useTabInfo, sessionId, useSession, useProjection, useStore, actions, refresh, focus, placeBeside, reveal, setAutoRefresh, renderSlot, renderFactorySlot, t, useContextMenu, } = props;
    const { tab, panel } = useTabInfo();
    const { getTriggerProps } = useContextMenu();
    const onOpen = useCallback((address) => {
        if (panel.isFloating)
            tab.actions.openResource(address);
        else
            tab.actions.openResource(address, { paneId: panel.id });
    }, [tab.actions, panel.id, panel.isFloating]);
    useEffect(() => tab.actions.bindCommands({ refresh: () => { refresh(panel.id); } }), [tab.actions, panel.id, refresh]);
    const execHost = useProjection('workingDirectoryHost') ?? undefined;
    const projectedCwd = useProjection('workingDirectory');
    const sessionCwd = useSession(s => s.cwd);
    const hostId = execHost?.id;
    const cwd = execHost?.cwd ?? resolveWorkingDirectory(projectedCwd, sessionCwd);
    // A directory link opens this page at that directory: the pane's tree expands
    // to it, marks its row, and scrolls it into view once, as a file tab's own
    // file is revealed once; another directory named later is revealed in turn.
    const target = tab.navigation.params?.path;
    useEffect(() => {
        reveal(panel.id, target === undefined ? undefined : resolveWorkspacePath(cwd, target));
    }, [reveal, panel.id, cwd, target]);
    // The setting belongs to a listed tree, so there is nothing to set before one.
    const autoRefresh = useStore((store) => {
        const tree = store.byPane[panel.id]?.tree;
        return tree?.root === cwd && tree?.hostId === hostId ? tree?.autoRefresh : undefined;
    });
    const searchBarOpen = useStore(store => store.byPane[panel.id]?.searchBarOpen) === true;
    useEffect(() => cwd === undefined ? undefined : placeBeside(tab.id), [cwd, placeBeside, tab.id]);
    if (cwd === undefined) {
        return (_jsx("div", { className: css.status, "data-files-state": "no-workspace", children: _jsx("p", { className: css.statusLine, children: t('noWorkspace') }) }));
    }
    const automatic = autoRefresh ?? true;
    const navigator = renderFactorySlot('sidebar.files.navigator', { useTabInfo, page: true, onOpen });
    return (_jsxs("div", { className: css.page, "data-files-page": true, children: [_jsxs("div", { className: css.header, children: [_jsx(PathLabel, { path: cwd, className: css.path, "data-files-path": true, ...getTriggerProps({ kind: 'directory', value: { sessionId, path: cwd, ...(hostId === undefined ? {} : { hostId }) } }) }), _jsx("span", { hidden: true, children: _jsx("button", { type: "button", className: css.tool, "aria-label": t('autoRefresh'), "aria-pressed": automatic, disabled: autoRefresh === undefined, "data-files-auto-refresh": true, title: t(automatic ? 'autoRefresh.disable' : 'autoRefresh.enable'), onClick: () => { setAutoRefresh(panel.id, !automatic); }, children: automatic ? _jsx(IconPauseOutlineRegular, {}) : _jsx(IconPlayOutlineRegular, {}) }) }), _jsx(Tooltip, { label: t('reload'), shortcutKeys: tab.refreshShortcut?.keys, side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: css.tool, "aria-label": t('reload'), "aria-keyshortcuts": tab.refreshShortcut?.aria, "data-files-reload": true, onClick: () => { refresh(panel.id); }, children: _jsx(IconRefreshOutlineRegular, {}) }) }), _jsx(Tooltip, { label: t('search.placeholder'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: css.tool, "aria-label": t('search.placeholder'), "aria-expanded": searchBarOpen, "data-files-search-toggle": true, onClick: (event) => {
                                if (searchBarOpen) {
                                    event.currentTarget.focus();
                                    actions.searchBarShown(panel.id, false);
                                }
                                else
                                    focus(panel.id);
                            }, children: _jsx(IconSearchOutlineRegular, {}) }) }), _jsx("div", { className: css.externalActions, children: renderSlot('sidebar.right.tab.files.actions', { absolutePath: cwd, ...(hostId === undefined ? {} : { hostId }) }) })] }), _jsx("div", { className: css.content, "data-files-content": true, children: navigator })] }));
}
//# sourceMappingURL=FilesBody.js.map