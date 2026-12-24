/** Shared toolbar warning trigger and non-modal anchored details list. */
import { type ReactNode } from 'react';
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client';
/** Inputs for a toolbar warning button and its CSS-anchored detail popover. */
export interface WarningNoticeProps {
    /** Non-empty detail lines listed inside the popover. */
    readonly items: readonly string[];
    /** Accessible name and tooltip for the toolbar warning button. */
    readonly triggerLabel: string;
    /** Heading shown at the top of the popover. */
    readonly title: string;
    /** Short explanation rendered above the item count. */
    readonly description: string;
    /** Localized summary of the number of listed items. */
    readonly countLabel: string;
    /** Accessible name for the popover close button. */
    readonly closeLabel: string;
    /** Identifies which preview warning this trigger represents in DOM hooks. */
    readonly marker: 'office-font' | 'pdf-page';
    /** Portal that places the details in the application document's body. */
    readonly Portal: ReturnType<GlobalStandardProps['useDocumentPortal']>;
}
/**
 * Render a toolbar warning trigger and an anchored non-modal details list.
 * @param props - non-empty detail items, localized labels, DOM marker, and document portal.
 * @returns the warning button and its anchored details dialog while expanded.
 */
export declare function WarningNotice({ items, triggerLabel, title, description, countLabel, closeLabel, marker, Portal, }: WarningNoticeProps): ReactNode;
//# sourceMappingURL=WarningNotice.d.ts.map