/** One mounted PDF.js viewer. The document session owns the Worker and must outlive this instance. */
import { type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist';
import type { ZoomViewportProps } from '../zoom/ZoomViewport.tsx';
import type { PdfPosition } from './store.ts';
interface ViewerOptions {
    readonly zoom: number;
    readonly position: PdfPosition;
    readonly initialPage?: PDFPageProxy | 'failed';
    readonly pageLabel: (page: number) => string;
    readonly failedPageLabel: (page: number) => string;
    readonly onPosition: (position: PdfPosition) => void;
    readonly onPageFailure: (page: number) => void;
}
/** PDF.js page layout, redraw and scroll position for a single preview. */
export declare class PreviewViewer {
    private readonly lifetime;
    private readonly pdf;
    private readonly resize;
    private readonly failedPages;
    private readonly settledPages;
    private settledPrefix;
    private readonly onPageFailure;
    private readonly beforeLayoutMutation;
    private readonly cancelRestore;
    private readonly checkReaderScroll;
    private readonly scheduleRestore;
    private readonly syncRestore;
    private initialZoom;
    private pageLabel;
    private failedPageLabel;
    /**
     * Mount a PDF.js viewer into the scrollport for a loaded document.
     * @param viewer - unpositioned page host directly inside the zoom scrollport.
     * @param document - loaded PDF, with its first page already available.
     * @param options - measured zoom, saved reading anchor, optional preloaded target page, and tab-local callbacks.
     */
    constructor(viewer: HTMLDivElement, document: PDFDocumentProxy, options: ViewerOptions);
    private recordSettled;
    private settlePage;
    private markPageFailed;
    /**
     * Set the localized accessible label on every page container, preserving failed-page state.
     * @param label - localized accessible name for each readable 1-based page, including detached pages.
     * @param failedLabel - localized accessible name for each 1-based page that failed to load or render.
     */
    labelPages(label: ViewerOptions['pageLabel'], failedLabel: ViewerOptions['failedPageLabel']): void;
    /**
     * Compute the width-fitting scale for the page crossing the scrollport midpoint.
     * @param inset - horizontal space kept free beside the page, in CSS pixels.
     * @returns the scale at which the page crossing the middle of the scrollport spans it, never above
     *   actual size; undefined until that page's own dimensions have loaded.
     */
    fitZoom(inset: number): number | undefined;
    /**
     * Apply a preset, fit-width, or gesture-anchored scale to the PDF.js viewer.
     * @param zoom - display multiplier at 96 DPI (direct `currentScale` accepts positive values below 0.1).
     * @param options - optional gesture anchor or automatic fit-width flag.
     */
    readonly applyZoom: NonNullable<ZoomViewportProps['applyZoom']>;
    /** Cancel rendering and detach the viewer before the session destroys its document. */
    destroy(): void;
}
export {};
//# sourceMappingURL=viewer.d.ts.map