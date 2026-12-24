/**
 * Models macOS drag hit testing in DOM order, independent of stacking and overflow clipping. The last
 * matching box wins. Authored none removes drag coverage while initial contributes no box.
 * @see [Source map](../../README.md#source-map)
 */
/**
 * One collected app-region box, in DOM order.
 *
 * Coordinates are viewport CSS pixels, the space `getBoundingClientRect`
 * reports, so collection and composition never rescale.
 */
export interface RegionRect {
    /** Left edge, viewport CSS pixels. */
    readonly x: number;
    /** Top edge, viewport CSS pixels. */
    readonly y: number;
    /** Box width in CSS pixels. */
    readonly width: number;
    /** Box height in CSS pixels. */
    readonly height: number;
    /** Whether this box declares `drag` (true) or `no-drag` (false). */
    readonly draggable: boolean;
}
/**
 * The attribute a chrome row puts on the element that owns its window drag.
 * ui-web `base.css` turns the mark into the one darwin drag rule, so the row's
 * own box is the window's draggable geometry.
 */
export declare const DRAG_MARK = "data-window-drag";
/**
 * The attribute the shell sets for one frame to make Electron recollect the
 * window's drag rects (electron#32341). While it is set, ui-web `base.css`
 * subtracts the marked box; the row marks inside it still declare drag and win in
 * document order, so the mark's only effect is that app-region values changed.
 */
export declare const RECALL_MARK = "data-window-drag-recall";
/**
 * The interactive-element selector that subtracts controls inside marked drag
 * rows or explicit controls scopes. Interactive viewports without nested drag
 * rows own their whole box instead of their clipped controls. ui-web `base.css`
 * scopes this on darwin; this constant is the source that sheet and its contract
 * spec compare against.
 */
export declare const INTERACTIVE_SELECTOR: string;
/**
 * Whether a box contains a viewport point. Edges belong to the box, matching
 * the half-open rectangles the window hit test uses.
 * @param rect - the collected box.
 * @param x - viewport x in CSS pixels.
 * @param y - viewport y in CSS pixels.
 * @returns true when the point lies inside the box.
 */
export declare function containsPoint(rect: RegionRect, x: number, y: number): boolean;
/**
 * Decide whether the window would drag when pressed at a point.
 * @param regions - collected boxes in DOM order.
 * @param x - viewport x in CSS pixels.
 * @param y - viewport y in CSS pixels.
 * @returns true when the last box containing the point is a drag box; false
 * when it is a no-drag box or no box contains the point.
 */
export declare function isDraggableAt(regions: readonly RegionRect[], x: number, y: number): boolean;
//# sourceMappingURL=regions.d.ts.map