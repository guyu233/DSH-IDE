/** Plugin page selection shared by the page and cross-plugin navigation. */
import { type EngineStoreHandle } from '@deepseek-ai/dsh-client-store';
/**
 * The main plugin workspace selection, or one bundle, official item, or bundle row of the Installed tab. A bundle or row
 * opened from a contributed tab names it in `returnTab`, and the bundle page's back returns to that tab's list.
 * `tabPage` is a page a contributed tab draws itself: `tab` is the tab that opened it and `page` the key that tab chose,
 * and the page shows only while that tab is selected.
 */
type View = {
    readonly kind: 'list';
} | {
    readonly kind: 'empty';
} | {
    readonly kind: 'package';
    readonly name: string;
    readonly returnTab?: string;
} | {
    readonly kind: 'item';
    readonly id: string;
} | {
    readonly kind: 'row';
    readonly name: string;
    readonly rowId: string;
    readonly returnTab?: string;
} | {
    readonly kind: 'section';
    readonly sectionId: string;
    readonly entryId: string;
} | {
    readonly kind: 'tabPage';
    readonly tab: string;
    readonly page: string;
};
/** Minimum width (px) of the My Plugins sidebar rail. */
export declare const MINE_SIDEBAR_MIN = 228;
/** Maximum width (px) of the My Plugins sidebar rail. */
export declare const MINE_SIDEBAR_MAX = 320;
/** localStorage key of the saved My Plugins sidebar width. */
export declare const MINE_SIDEBAR_WIDTH_STORAGE_KEY = "dsh.plugin-manager.sidebar-width";
/**
 * Clamp a sidebar width into the desktop drag range `[MINE_SIDEBAR_MIN, MINE_SIDEBAR_MAX]`.
 * @param width - candidate sidebar width in pixels.
 * @returns integer pixel width within the allowed bounds.
 */
export declare function clampSidebarWidth(width: number): number;
/** `installed` is the page's own tab; any other value is the id of a `plugins.tab` entry. */
type NavigationState = {
    view: View;
    tab: string;
    detailTabs: Record<string, 'overview' | 'settings'>;
    expandedGroups: string[];
    navScrollTop: number;
    detailScrollTop: number;
    sidebarWidth: number | null;
};
type NavigationActions = {
    setView: (draft: NavigationState, view: View) => void;
    setTab: (draft: NavigationState, tab: string) => void;
    setDetailTab: (draft: NavigationState, name: string, tab: 'overview' | 'settings') => void;
    toggleGroup: (draft: NavigationState, groupId: string) => void;
    setNavScrollTop: (draft: NavigationState, top: number) => void;
    setDetailScrollTop: (draft: NavigationState, top: number) => void;
    setSidebarWidth: (draft: NavigationState, width: number) => void;
    openUpgradedPackage: (draft: NavigationState, name: string) => void;
    forgetRemovedPackages: (draft: NavigationState, removedNames: readonly string[]) => void;
};
/**
 * Create plugin page selection before the first page render.
 * @param savedSidebarWidth - previously persisted sidebar width, or null/undefined to use the default minimum width.
 * @returns the registration-owned navigation store handle.
 */
export declare function createNavigationStore(savedSidebarWidth?: number | null): EngineStoreHandle<NavigationState, NavigationActions>;
export {};
//# sourceMappingURL=navigation-store.d.ts.map