/**
 * Registers the text tab body and title under the same definition ID. The file resource supplies
 * metadata while the preview owns page reads.
 * @see [What it registers](../../README.md#what-it-registers)
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { WorkspaceFileParams } from '@deepseek-ai/dsh-api-workspace-files/client';
import { DocumentPreviewRegistry } from './document/registry.ts';
import type { SyncedConfig } from '@deepseek-ai/dsh-client-config/types';
import type { DocumentPreviewConfig } from '../types.ts';
export type { SidebarDocumentPreviewKey } from './locales.ts';
export type { TextPreviewProps } from './TextPreview.tsx';
export type { TextInjected } from './face.ts';
export type { ReadDocumentBytes, DocumentFileBytes, ReadWorkspaceFilePage, SessionFile, WorkspaceFilesReadRemote } from './rpc.ts';
export type { TextPage, TextState, TextStore, TextTabState } from './store.ts';
export type { DocumentContent, DocumentPreviewProps, DocumentScrollNavigation, DocumentTextPage } from './document/contract.ts';
export type { DocumentLoadMode, DocumentPreviewDefinition } from './document/registry.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** File-extension renderer registrations, independent from their keyed document bodies. */
        documentPreviews: DocumentPreviewRegistry;
    }
}
declare module '@deepseek-ai/dsh-client-ui-sidebar-right/client' {
    interface SidebarRightResourceParamsMap {
        /** File line navigation supported by the text preview. */
        file: WorkspaceFileParams;
    }
    interface SidebarRightTabParamsMap {
        /** Transient Markdown supplied when a compaction row is opened. */
        'compaction-summary': {
            readonly summaryMarkdown: string;
        };
    }
}
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** Text-preview progress, paging, change, control, and failure lines. */
        sidebarDocumentPreview: import('./locales.ts').SidebarDocumentPreviewKey;
    }
}
/**
 * Required browser services: the tab registry, the slot registry, copy, and the
 * workspace Remote for bytes and paged text reads.
 */
export declare const inject: string[];
/**
 * Client plugin body: register the type, its dictionaries, its body, and its chip title.
 * @param ctx - client root context carrying the registry, slots, copy, and file readers.
 * @param config - Host-synced Office and Excel limits, read once here; an absent value uses the schema defaults.
 */
export declare function apply(ctx: ClientContext, config: SyncedConfig<DocumentPreviewConfig>): void;
export type { OfficeBodyProps } from './office/OfficeBody.tsx';
//# sourceMappingURL=index.d.ts.map