/** Restorable PDF viewing preferences; document objects and canvases remain component-local. */
import { type EngineStoreHandle } from '@deepseek-ai/dsh-client-store';
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import type { ZoomPreference } from '../zoom/types.ts';
/** Reading anchor in unscaled PDF user-space points; omitted axis coordinates keep that axis at 0. */
export interface PdfPosition {
    readonly page: number;
    readonly top?: number;
    readonly left?: number;
}
/** One tab's reading anchor, optional zoom preference, and corrupted pages for the current load. */
export interface PdfView {
    readonly position: PdfPosition;
    readonly zoom?: ZoomPreference;
    /** Sorted 1-based page numbers that failed to load or render in the active preview. */
    readonly failedPages?: readonly number[];
}
/** Page state isolated by the owning tab record. */
export interface PdfState {
    byTab: Record<TabId, PdfView>;
}
type PdfActions = {
    position: (draft: PdfState, tabId: TabId, position: PdfPosition) => void;
    zoom: (draft: PdfState, tabId: TabId, zoom: ZoomPreference) => void;
    failPage: (draft: PdfState, tabId: TabId, page: number) => void;
    clearFailedPages: (draft: PdfState, tabId: TabId) => void;
    forget: (draft: PdfState, tabId: TabId) => void;
};
/**
 * Declare the reading anchor and zoom preference isolated by tab identity.
 * @returns a store declaration instantiated by the document slot for each Session.
 */
export declare function createPdfStore(): EngineStoreHandle<PdfState, PdfActions>;
/** Store declaration used by the PDF body registration. */
export type PdfStore = ReturnType<typeof createPdfStore>;
export {};
//# sourceMappingURL=store.d.ts.map