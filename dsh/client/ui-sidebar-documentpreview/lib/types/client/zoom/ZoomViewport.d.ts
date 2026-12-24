/** Shared zoom viewport, gesture handling, anchoring, and fit-width measurement. */
import { type ReactNode } from 'react';
import { type ZoomLabels, type ZoomPreference } from './types.ts';
/** Gesture anchor in viewport client coordinates. */
export interface ZoomOrigin {
    readonly clientX: number;
    readonly clientY: number;
}
/** Scale application metadata passed from the zoom viewport to a renderer-owned viewer. */
export interface ZoomApplyOptions {
    /** Gesture anchor in client coordinates; absent for presets and automatic fit-width updates. */
    readonly origin?: ZoomOrigin | undefined;
    /** True when the scale comes from automatic fit-width remeasurement rather than an explicit reader action. */
    readonly autoFit?: boolean | undefined;
}
/** @returns an actual-size scale that only shrinks content wider than the viewport. */
export declare function fitWidthZoom(viewportWidth: number, intrinsicWidth: number | undefined, horizontalInset?: number): number;
/** Shared viewport inputs for renderer-owned content and tab state. */
export interface ZoomViewportProps {
    readonly preference: ZoomPreference;
    readonly intrinsicWidth: number | undefined;
    readonly horizontalInset?: number;
    readonly labels: ZoomLabels;
    readonly signal: AbortSignal;
    /** Reports the reader's choice. The viewport shows the preference its owner then passes back. */
    readonly onPreference: (preference: ZoomPreference) => void;
    /** The renderer scales and anchors its own content; otherwise the viewport scales a CSS surface. */
    readonly applyZoom?: (zoom: number, options?: ZoomApplyOptions) => void;
    readonly children: ReactNode;
}
/**
 * Keep zoom controls and trackpad gestures independent from document rendering.
 * @param props - renderer content, intrinsic width, tab preference, and localized labels.
 * @returns the owned scrollport and floating zoom controls.
 */
export declare function ZoomViewport(props: ZoomViewportProps): ReactNode;
/** Shared surface class for actual-size and fit-width layout. */
export declare const zoomSurfaceClass: string;
//# sourceMappingURL=ZoomViewport.d.ts.map