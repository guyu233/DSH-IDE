import { jsx as _jsx } from "react/jsx-runtime";
import { WarningNotice } from '../WarningNotice.js';
/**
 * Show a warning while any page of the current PDF preview could not be rendered.
 * @param props - tab reader, PDF store, document portal, and localized copy.
 * @returns a warning button and its anchored page list, or nothing when every page rendered.
 */
export function PdfPageNoticeAction({ useTabInfo, useStore, useDocumentPortal, t }) {
    const { tab } = useTabInfo();
    const failedPages = useStore(state => state.byTab[tab.id]?.failedPages);
    const Portal = useDocumentPortal();
    if (failedPages === undefined || failedPages.length === 0)
        return null;
    return _jsx(WarningNotice, { items: failedPages.map(page => t('pageImage', { page })), triggerLabel: t('viewFailedPages', { count: failedPages.length }), title: t('failedPagesTitle'), description: t('failedPagesDescription'), countLabel: t('failedPagesCount', { count: failedPages.length }), closeLabel: t('closeDetails'), marker: "pdf-page", Portal: Portal });
}
//# sourceMappingURL=PageNotice.js.map