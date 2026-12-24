/**
 * Scroll navigation away before moving the nested list and reverse that order on return. Keep one handler
 * through momentum when a gesture spans both scrollers. Leave list-only gestures native.
 * @see [Scrollbars](../../README.md#scrollbars)
 */
import type { RefCallback } from 'react';
import type { UseSectionScroller } from './contract/slots.ts';
/** Sidebar-owned state of one hand-off. */
export interface ScrollHandoff {
    /** Ref callback for the sidebar's own viewport; binds the wheel hand-off and the drag edge-scrolling listeners. */
    readonly bindViewportRef: RefCallback<HTMLElement>;
    /** Hook handed to the `sidebar.workspaces` occupant through the slot's hookContext. */
    readonly useSectionScroller: UseSectionScroller;
}
/**
 * Create the hand-off for one sidebar render tree.
 * @returns The viewport ref callback and the occupant hook; both keep their identity.
 */
export declare function createScrollHandoff(): ScrollHandoff;
//# sourceMappingURL=scroll-handoff.d.ts.map