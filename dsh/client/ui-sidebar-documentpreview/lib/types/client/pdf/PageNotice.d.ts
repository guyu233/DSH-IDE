/** Toolbar warning and non-modal details for PDF pages that could not be displayed. */
import type { ReactNode } from 'react';
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { PdfStore } from './store.ts';
/** PDF toolbar inputs share the body's tab-local view store. */
export type PdfPageNoticeActionProps = PropsRuntime<'sidebar.right.tab.document.action'> & PropsStore<PdfStore> & PropsLocale<'sidebarPdf'>;
/**
 * Show a warning while any page of the current PDF preview could not be rendered.
 * @param props - tab reader, PDF store, document portal, and localized copy.
 * @returns a warning button and its anchored page list, or nothing when every page rendered.
 */
export declare function PdfPageNoticeAction({ useTabInfo, useStore, useDocumentPortal, t }: PdfPageNoticeActionProps): ReactNode;
//# sourceMappingURL=PageNotice.d.ts.map