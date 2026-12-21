/**
 * The way into the hidden main sidebar: one button in the conversation header's
 * corner seat, visible only while that sidebar is collapsed. The button reads
 * `ctx.layout.sidebarCollapsed` and calls `ctx.layout.toggleSidebar()`; it never
 * touches this package's per-session right-sidebar store. Desktop renders
 * nothing while the main sidebar is expanded; mobile keeps the disabled button
 * mounted to preserve the title width during the drawer slide.
 *
 * The glyph is the panel icon mirrored so the divider sits on the right edge,
 * matching the main sidebar's right-column placement.
 */
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client';
import type { InjectFace, HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client';
import { type ReactNode } from 'react';
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
/** The button's props: the header corner seat, layout hooks, and copy. */
export type ExpandButtonProps = PropsRuntime<'conversation.session.header.corner'> & PropsLocale<'sidebarRight'> & InjectFace<{
    toggleSidebar: () => void;
    hooks: {
        shortcuts: HostObservable<readonly ShortcutCatalogEntry[]>;
        sidebarCollapsed: HostObservable<boolean>;
    };
}>;
/** Expands the collapsed main sidebar; desktop hides it while expanded. */
export declare function ExpandButton({ t, useShortcuts, useSidebarCollapsed, toggleSidebar, useMobile }: ExpandButtonProps): ReactNode;
//# sourceMappingURL=ExpandButton.d.ts.map