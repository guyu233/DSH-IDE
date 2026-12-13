/**
 * Shared Start doorway: compass + pinned entry capsules + optional More tools.
 * Callers supply `onOpen(kind)` — this tree never mounts tool tab bodies.
 */
import { type ReactNode } from 'react';
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client';
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { SidebarRightGuideBox } from '../../tab-registry.ts';
import type { UseSidebarRightTabInfo } from '../../contract/slots.ts';
/** Entry count past which descriptions drop to stay light. */
export declare const MAX_DESCRIBED_GUIDE_ENTRIES = 4;
/** Compass frame around the doorway capsules. */
export declare function ShippedGuide({ children, compact, preview }: {
    children: ReactNode;
    compact?: boolean;
    preview?: boolean;
}): ReactNode;
/** Props for the reusable Start launcher surface. */
export interface GuideLauncherProps {
    readonly entries: readonly SidebarRightGuideBox[];
    readonly unpinned: readonly string[];
    readonly shortcuts: readonly ShortcutCatalogEntry[];
    readonly hasEntryActions: boolean;
    readonly moreLabel: string;
    readonly onOpen: (kind: string) => void;
    readonly setPinned: (id: string, pinned: boolean) => void;
    /** Compact layout for header Menu cards. */
    readonly compact?: boolean;
    /** Preview rows: icon + title only, denser chrome (IDE Start / header card). */
    readonly preview?: boolean;
    /**
     * Compact-only fallback when `renderSlot` is absent (header doorway): open the
     * full Start/guide page so More tools is reachable without claiming its slot.
     */
    readonly onMore?: () => void;
    /** Optional keyed entry + More slots (guide tab). Header card uses EntryBox only. */
    readonly renderSlot?: PropsRenderSlots<'sidebar.right.tab.guide.entry' | 'sidebar.right.tab.guide.actions'>['renderSlot'];
    readonly useTabInfo?: UseSidebarRightTabInfo;
}
/**
 * Start doorway UI. Picking an entry only invokes `onOpen` — no tool body mounts here.
 */
export declare function GuideLauncher({ entries, unpinned, shortcuts, hasEntryActions, moreLabel, onOpen, setPinned, compact, preview, onMore, renderSlot, useTabInfo, }: GuideLauncherProps): ReactNode;
//# sourceMappingURL=GuideLauncher.d.ts.map