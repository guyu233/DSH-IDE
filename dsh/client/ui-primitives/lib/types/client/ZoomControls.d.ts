/** Live percentage display updated independently from the document tree. */
export interface ZoomControlsHandle {
    /** @param zoom - current gesture scale multiplier. */
    showZoom: (zoom: number) => void;
}
/**
 * Present optional fitting, fixed presets, and incremental controls.
 * @param props - committed `zoom`, optional `fit` row (omitted: no fitting row), localized labels, `visible`, optional
 *   owner `className`, and zoom and activity callbacks.
 * @param ref - `showZoom` displays a transient scale until `zoom` changes.
 * @returns a localized zoom toolbar.
 */
export declare const ZoomControls: any;
//# sourceMappingURL=ZoomControls.d.ts.map