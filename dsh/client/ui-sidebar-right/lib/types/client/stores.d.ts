/**
 * Commits each docking intent and its layout repairs as one history entry. Expanded panes must stay
 * populated. A page kind is unique within its pane, so merging duplicates retains the destination tab.
 * Unchanged focus adds no history.
 * @see [State](../../README.md#state)
 */
import { type EngineStoreHandle } from '@deepseek-ai/dsh-client-store';
import type { DockMode, DockZone, FloatRect, History, LayoutState, PaneId, SplitId, TabId, TabOpenMode } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import { type SidebarRightSeed } from './contract/seed.ts';
import type { SidebarRightDestination } from './contract/slots.ts';
/** One session's docking surface: the layout, its sequence, and the id counter. */
export interface SurfaceState {
    readonly layout: LayoutState;
    readonly history: History;
    /** How many ids this surface has minted; carried so replay stays reproducible. */
    readonly minted: number;
}
/**
 * Every session's surface, keyed by session id.
 *
 * Written mutable because an action receives this type as its draft; the
 * immutability that matters is behavioural — actions only ever assign a whole
 * new map, never reach into one.
 */
export interface SidebarRightState {
    bySession: Record<string, SurfaceState>;
}
/**
 * Decide whether an explicit close may remove a tab.
 * @param surface - current surface.
 * @param tabId - tab requested for closing.
 * @returns false for a missing tab or the guide standing as the only docked tab.
 */
export declare function canCloseTab(surface: SurfaceState, tabId: TabId): boolean;
/**
 * What the navigation controller asks the store to open, the address already
 * claimed. Placement is by `replaceTab` first, then `paneId`, then the active pane.
 */
export interface OpenContentIntent {
    readonly kind: string;
    readonly contentId: string;
    readonly title: string;
    /** Land a new tab in this pane. */
    readonly paneId?: PaneId;
    /** Split the target pane and put new content alone in the new pane. */
    readonly preferNewPane?: boolean;
    /** Land new content in this tab's place and close it in the same entry; a reveal keeps it. See `SidebarRightPlacement.replaceTab`. */
    readonly replaceTab?: TabId;
    /** Resource tabs reveal an existing identity by default; `false` permits duplicates. Pages always deduplicate within the target pane. */
    readonly revealIfOpened?: boolean;
    /** Background modes preserve selection and expansion for both new and reused tabs. */
    readonly openMode?: TabOpenMode;
    /** Settle in this host instead, ignoring every placement field above; see `SidebarRightOpenResourceOptions.destination`. */
    readonly destination?: SidebarRightDestination;
}
/**
 * First tab showing (kind, contentId) in one host: docked panes in visual
 * order, or floating panels from the bottom of the stack.
 * @param state - current layout.
 * @param destination - the host searched.
 * @param contentId - the content identity.
 * @param kind - the claimed kind.
 * @returns the tab, or `undefined` when that host shows no such content.
 */
export declare function findHostContentTab(state: LayoutState, destination: SidebarRightDestination, contentId: string, kind: string): TabId | undefined;
/**
 * The surface a session starts with: collapsed, one pane, no tabs. The default
 * page is not seeded here — the settle rule seeds it when the column first
 * expands still empty, so a collapsed column never holds a page nobody asked
 * for, and an open into a fresh surface shows only what it opened.
 * @returns the initial surface.
 */
export declare function createSurface(): SurfaceState;
/**
 * Whether a tab stands alone on the docked surface: its pane is the sole docked
 * pane and holds nothing else. Floating panels do not count — they render
 * whether or not the column is expanded.
 * @param state - current layout.
 * @param tabId - the tab asked about.
 * @returns `true` for the docked surface's only tab.
 */
export declare function soleDockedTab(state: LayoutState, tabId: TabId): boolean;
/** Declared write set; each entry is one settled intent. */
type SidebarRightActions = {
    open: (draft: SidebarRightState, sessionId: string) => void;
    setExpanded: (draft: SidebarRightState, sessionId: string, expanded: boolean) => void;
    toggleExpanded: (draft: SidebarRightState, sessionId: string) => void;
    setMode: (draft: SidebarRightState, sessionId: string, mode: DockMode) => void;
    setFullscreen: (draft: SidebarRightState, sessionId: string, fullscreen: boolean, autoFullscreen: boolean) => void;
    splitPane: (draft: SidebarRightState, sessionId: string, paneId?: PaneId, settled?: (paneId: PaneId) => void) => void;
    openContent: (draft: SidebarRightState, sessionId: string, intent: OpenContentIntent, settled: (tabId: TabId) => void) => void;
    duplicateTab: (draft: SidebarRightState, sessionId: string, tabId: TabId) => void;
    closeTab: (draft: SidebarRightState, sessionId: string, tabId: TabId) => void;
    focusTab: (draft: SidebarRightState, sessionId: string, tabId: TabId, reveal?: boolean) => void;
    /** Select a tab in its pane outside the layout history, preserving the undo position and redo branch. */
    selectTab: (draft: SidebarRightState, sessionId: string, tabId: TabId) => void;
    focusPane: (draft: SidebarRightState, sessionId: string, paneId: PaneId) => void;
    placeTab: (draft: SidebarRightState, sessionId: string, tabId: TabId, toPaneId: PaneId, index: number) => void;
    dropTab: (draft: SidebarRightState, sessionId: string, tabId: TabId, paneId: PaneId, zone: DockZone) => void;
    floatTab: (draft: SidebarRightState, sessionId: string, tabId: TabId, rect?: FloatRect) => void;
    unfloatPane: (draft: SidebarRightState, sessionId: string, paneId: PaneId) => void;
    /** Return a tab's floating pane, if any, to the docked column as its active page, then set the column's expansion. */
    dockTabExpanded: (draft: SidebarRightState, sessionId: string, tabId: TabId, expanded: boolean) => void;
    moveFloat: (draft: SidebarRightState, sessionId: string, paneId: PaneId, x: number, y: number) => void;
    resizeFloat: (draft: SidebarRightState, sessionId: string, paneId: PaneId, rect: FloatRect) => void;
    resizeSplit: (draft: SidebarRightState, sessionId: string, splitId: SplitId, sizes: readonly number[]) => void;
    undo: (draft: SidebarRightState, sessionId: string) => void;
    redo: (draft: SidebarRightState, sessionId: string) => void;
};
/**
 * Create the Sidebar store handle with per-Session JSON persistence in localStorage.
 *
 * The default page arrives as a thunk: a pane is seeded when a split or an
 * expansion of an empty column needs one, which can be long after the store was
 * built and in a language the user has since changed to.
 * @param seed - the registered default page, read at each mint.
 * @returns the handle (spec, type, identity, and factory in one).
 */
export declare function createSidebarRightStore(seed: () => SidebarRightSeed): EngineStoreHandle<SidebarRightState, SidebarRightActions>;
export {};
//# sourceMappingURL=stores.d.ts.map