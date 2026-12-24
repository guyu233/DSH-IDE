/**
 * Shares page identity and default selection between the registry and layout store. The guide uses
 * ordinary tab registration and remains available for empty panes.
 * @see [The guide](../../../README.md#the-guide)
 */
import type { TabRecord } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import type { SidebarRightTabRegistry } from '../tab-registry.ts';
/** One pane's initial page, resolved from the current registered guide entries. */
export interface SidebarRightSeed {
    readonly kind: string;
    readonly title: string;
}
/**
 * Resolve the default page from the registered entry count.
 * @param tabs - current tab registry.
 * @returns the sole entry, or the guide when there are zero or multiple entries.
 */
export declare function defaultSeed(tabs: SidebarRightTabRegistry): SidebarRightSeed;
/** The guide tab's kind. */
export declare const GUIDE_KIND = "guide";
/**
 * The address a page tab is recorded under: `sidebar://<kind>`. The scheme is
 * this package's bookkeeping for `openTab`, spelled here and nowhere else; a
 * caller names the kind and never sees or composes the address.
 * @param kind - the page type's kind.
 * @returns the page's address.
 */
export declare function pageAddress(kind: string): string;
/** Namespace content keys separately from page instances of the same kind.
 * @param kind - registered tab kind.
 * @returns the reserved address prefix for a window's transient content.
 */
export declare function contentPrefix(kind: string): string;
/** Recognize a transient content occurrence without loading its plugin.
 * @param tab - tab identity saved in the layout.
 * @returns whether openContent owns this occurrence's window-local content.
 */
export declare function isContentTab(tab: TabRecord): boolean;
//# sourceMappingURL=seed.d.ts.map