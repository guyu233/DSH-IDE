/** Native controls, font warnings, and nested PDF notices in the owning document toolbar. */
import type { ReactNode } from 'react';
import type { PropsLocale, PropsRuntime, PropsStore, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { OfficeStore } from './store.ts';
/** Office toolbar inputs share the body’s conversion result and forward nested PDF notices. */
export type OfficeFontActionProps = PropsRuntime<'sidebar.right.tab.document.action'> & PropsStore<OfficeStore> & PropsLocale<'sidebarOffice'> & PropsRenderSlots<'sidebar.right.tab.document.office.native.action' | 'sidebar.right.tab.document.office.pdf.action'>;
/**
 * Show native actions, font details, and forwarded PDF page notices for the loaded Office revision.
 * @param props - toolbar revision, tab reader, Office store, document portal, and localized copy.
 * @returns native header controls, any settled conversion font warning, and forwarded PDF warnings.
 */
export declare function OfficeFontAction({ content, useTabInfo, useStore, useDocumentPortal, t, renderSlot }: OfficeFontActionProps): ReactNode;
//# sourceMappingURL=OfficeFontAction.d.ts.map