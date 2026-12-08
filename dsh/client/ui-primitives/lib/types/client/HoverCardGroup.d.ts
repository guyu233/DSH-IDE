import { type ReactNode } from 'react';
/** Private coordination shared only by opted-in HoverCards inside one mounted group. */
export declare const HoverCardGroupContext: any;
/**
 * Share first-display dwell across a list and its active portal, including the card's existing pointer grace.
 * @param props.children - list contents, including opted-in HoverCards.
 * @param props.className - classes for the physical list container.
 * @param props.as - physical container tag; use span to preserve inline text layout.
 * @returns the list container and its private hover coordinator.
 */
export declare function HoverCardGroup({ children, className, as: Container }: {
    children: ReactNode;
    className?: string | undefined;
    as?: 'div' | 'span';
}): any;
//# sourceMappingURL=HoverCardGroup.d.ts.map