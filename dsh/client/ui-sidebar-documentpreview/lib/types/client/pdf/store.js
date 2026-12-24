/** Restorable PDF viewing preferences; document objects and canvases remain component-local. */
import { defineStore } from '@deepseek-ai/dsh-client-store';
const INITIAL_POSITION = { page: 1 };
/**
 * Declare the reading anchor and zoom preference isolated by tab identity.
 * @returns a store declaration instantiated by the document slot for each Session.
 */
export function createPdfStore() {
    return defineStore({
        init: () => ({ byTab: {} }),
        actions: {
            /**
             * Record the current reading anchor in PDF user-space points.
             * @param draft - view state.
             * @param tabId - owning tab.
             * @param position - 1-based page and optional unscaled PDF coordinates.
             */
            position: (draft, tabId, position) => {
                const current = draft.byTab[tabId]?.position;
                if (current?.page === position.page && current.top === position.top && current.left === position.left)
                    return;
                draft.byTab[tabId] = { ...draft.byTab[tabId], position };
            },
            /**
             * Record the selected zoom preference.
             * @param draft - view state.
             * @param tabId - owning tab.
             * @param zoom - selected scale multiplier.
             */
            zoom: (draft, tabId, zoom) => {
                draft.byTab[tabId] = { ...draft.byTab[tabId], position: draft.byTab[tabId]?.position ?? INITIAL_POSITION, zoom };
            },
            /**
             * Record a corrupted 1-based page for the active load.
             * @param draft - view state.
             * @param tabId - owning tab.
             * @param page - failed 1-based page.
             */
            failPage: (draft, tabId, page) => {
                const existing = draft.byTab[tabId];
                const pages = existing?.failedPages ?? [];
                if (pages.includes(page))
                    return;
                draft.byTab[tabId] = {
                    ...existing,
                    position: existing?.position ?? INITIAL_POSITION,
                    failedPages: [...pages, page].sort((left, right) => left - right),
                };
            },
            /**
             * Clear failed-page notices when reloading or leaving the PDF view.
             * @param draft - view state.
             * @param tabId - owning tab.
             */
            clearFailedPages: (draft, tabId) => {
                const existing = draft.byTab[tabId];
                if (existing?.failedPages === undefined)
                    return;
                const { failedPages: _, ...rest } = existing;
                draft.byTab[tabId] = rest;
            },
            /**
             * Discard all state for a closed tab.
             * @param draft - view state.
             * @param tabId - closed tab whose preferences are discarded.
             */
            forget: (draft, tabId) => {
                const remaining = {};
                for (const [id, view] of Object.entries(draft.byTab)) {
                    if (id !== tabId)
                        remaining[id] = view;
                }
                draft.byTab = remaining;
            },
        },
    });
}
//# sourceMappingURL=store.js.map