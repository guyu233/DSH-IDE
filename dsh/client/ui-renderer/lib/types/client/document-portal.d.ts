/** Document-level listeners and a portal that retains its source's package style scope. */
import { type FC, type ReactNode } from 'react';
/** Each keyboard handler receives the native event even when focus is outside the portal. */
export interface DocumentPortalProps {
    readonly children?: ReactNode;
    readonly onKeyDown?: (event: KeyboardEvent) => void;
    readonly onKeyDownCapture?: (event: KeyboardEvent) => void;
}
/**
 * Bind one stable component to the application's mount document, independently of the caller's JavaScript realm.
 * @param doc - Document of this application mount.
 * @returns Component that places its children in the document portal host without imposing a layout box. Its
 *   `[data-document-portal]` wrapper is a direct child of that host (IDE floating theme root, else body).
 *   Children mount in the portal's own commit under the source's package marker before their layout effects run.
 */
export declare function createDocumentPortal(doc: Document): FC<DocumentPortalProps>;
//# sourceMappingURL=document-portal.d.ts.map