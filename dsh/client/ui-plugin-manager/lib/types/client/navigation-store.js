/** Plugin page selection shared by the page and cross-plugin navigation. */
import { defineStore } from '@deepseek-ai/dsh-client-store';
/** Minimum width (px) of the My Plugins sidebar rail. */
export const MINE_SIDEBAR_MIN = 228;
/** Maximum width (px) of the My Plugins sidebar rail. */
export const MINE_SIDEBAR_MAX = 320;
/** localStorage key of the saved My Plugins sidebar width. */
export const MINE_SIDEBAR_WIDTH_STORAGE_KEY = 'dsh.plugin-manager.sidebar-width';
/**
 * Clamp a sidebar width into the desktop drag range `[MINE_SIDEBAR_MIN, MINE_SIDEBAR_MAX]`.
 * @param width - candidate sidebar width in pixels.
 * @returns integer pixel width within the allowed bounds.
 */
export function clampSidebarWidth(width) {
    return Math.min(MINE_SIDEBAR_MAX, Math.max(MINE_SIDEBAR_MIN, Math.round(width)));
}
/**
 * Create plugin page selection before the first page render.
 * @param savedSidebarWidth - previously persisted sidebar width, or null/undefined to use the default minimum width.
 * @returns the registration-owned navigation store handle.
 */
export function createNavigationStore(savedSidebarWidth) {
    const sidebarWidth = savedSidebarWidth === undefined || savedSidebarWidth === null ? null : clampSidebarWidth(savedSidebarWidth);
    return defineStore({
        init: () => ({
            view: { kind: 'list' }, tab: 'installed', detailTabs: {}, expandedGroups: [], navScrollTop: 0, detailScrollTop: 0, sidebarWidth,
        }),
        actions: {
            setView: (draft, view) => {
                draft.view = view;
                draft.detailScrollTop = 0;
            },
            setTab: (draft, tab) => { draft.tab = tab; },
            setDetailTab: (draft, name, tab) => { draft.detailTabs[name] = tab; },
            toggleGroup: (draft, groupId) => {
                const index = draft.expandedGroups.indexOf(groupId);
                if (index >= 0)
                    draft.expandedGroups.splice(index, 1);
                else
                    draft.expandedGroups.push(groupId);
            },
            setNavScrollTop: (draft, top) => { draft.navScrollTop = top; },
            setDetailScrollTop: (draft, top) => { draft.detailScrollTop = top; },
            setSidebarWidth: (draft, width) => { draft.sidebarWidth = clampSidebarWidth(width); },
            openUpgradedPackage: (draft, name) => {
                draft.tab = 'installed';
                if (draft.view.kind !== 'package' || draft.view.name !== name || draft.view.returnTab !== undefined) {
                    draft.view = { kind: 'package', name };
                    draft.detailScrollTop = 0;
                }
            },
            forgetRemovedPackages: (draft, removedNames) => {
                if ((draft.view.kind === 'package' || draft.view.kind === 'row') && removedNames.includes(draft.view.name)) {
                    draft.view = { kind: 'empty' };
                    draft.detailScrollTop = 0;
                }
            },
        },
    });
}
//# sourceMappingURL=navigation-store.js.map