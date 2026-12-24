/** Local grouped navigation for installed plugins, built-in settings, and experimental extensions. */
import { type ReactNode } from 'react';
import type { PluginSectionToggle } from './slot-contract.ts';
import type { Translate } from './presentation.ts';
/** A navigation destination owned by the plugin manager workspace. */
export interface MyPluginEntry {
    readonly id: string;
    readonly label: string;
    /** Package name used by sidebar filtering and element targeting alongside the display label. */
    readonly packageName?: string;
    /** Additional localized titles retained for cross-language sidebar search. */
    readonly searchTitles?: readonly string[];
    /** Built-in item identifier used for element targeting. */
    readonly itemId?: string;
    /** Host enablement for package entries; built-in settings omit it. */
    readonly enabled?: boolean;
    /** Controls contributed by entries without a bundle detail action. */
    readonly customToggle?: PluginSectionToggle | undefined;
    readonly needsInstall?: boolean;
    /** Host runtime status tag for package entries (`running`, `off`, `failed`, etc.). */
    readonly status?: string;
    readonly highlighted?: boolean;
    readonly hasUpdate?: boolean;
    readonly iconSrc?: string | undefined;
    readonly iconKind?: string | undefined;
}
/** A group retains the Host inventory ordering and optional collapsed row cap. */
export interface MyPluginGroup {
    readonly id: string;
    readonly label: string;
    readonly entries: readonly MyPluginEntry[];
    readonly initiallyVisibleIds?: readonly string[];
    /** Maximum collapsed rows; an otherwise hidden selected entry occupies the final slot. */
    readonly initiallyVisibleCount?: number;
    /** Keep enabled entries visible while collapsed even past `initiallyVisibleCount`. */
    readonly pinEnabled?: boolean;
    /** Optional `+` icon action rendered on the right of the group header. */
    readonly headerAction?: {
        readonly label: string;
        readonly active?: boolean;
        readonly onClick: () => void;
        readonly items?: undefined;
    } | {
        readonly label: string;
        readonly items: readonly {
            readonly id: string;
            readonly label: string;
            readonly onSelect: () => void;
        }[];
    };
    /** Keep the group header visible when its entries list is empty and no search filter is active. */
    readonly keepWhenEmpty?: boolean;
}
/**
 * Render grouped sidebar navigation with pinned, real-time label/package-name search and in-place group folding.
 * Retains the search query and expansion state across compact detail transitions.
 * @param props - layout mode, visibility, groups, active selection, selection handler, and translator.
 * @returns the sidebar navigation rail.
 */
export declare function MyPluginsWorkspace({ compact, hidden, loading, announceLoading, notices, groups, selected, onSelect, t, expandedGroups: controlledExpandedGroups, onToggleGroup, initialScrollTop, onScrollTopChange, sidebarWidth, onResizeSidebar, }: {
    readonly compact: boolean;
    readonly hidden: boolean;
    readonly loading: boolean;
    /** Announce loading as a status region; omit when the adjacent detail skeleton owns the status role. */
    readonly announceLoading?: boolean;
    /** Inventory and client synchronization notices follow the last visible group. */
    readonly notices?: ReactNode;
    readonly groups: readonly MyPluginGroup[];
    readonly selected: string | undefined;
    readonly onSelect: (id: string) => void;
    readonly t: Translate;
    /** Controlled expanded group ids persisted across panel and tab switches. */
    readonly expandedGroups?: ReadonlySet<string>;
    /** Toggle a persisted group's expanded state. */
    readonly onToggleGroup?: (groupId: string) => void;
    /** Initial sidebar scroll offset restored once real entries load. */
    readonly initialScrollTop?: number;
    /** Persist the sidebar scroll offset when the navigation rail unmounts. */
    readonly onScrollTopChange?: (scrollTop: number) => void;
    /** Current persisted desktop sidebar width, or null for the default minimum width. */
    readonly sidebarWidth?: number | null;
    /** Persist a resized desktop sidebar width. */
    readonly onResizeSidebar?: (width: number) => void;
}): ReactNode;
//# sourceMappingURL=MyPluginsWorkspace.d.ts.map