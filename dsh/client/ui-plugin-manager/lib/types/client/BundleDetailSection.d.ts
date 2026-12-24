/** A bundle's long description on its page: the Markdown document the Host reads for it. */
import { type ReactNode } from 'react';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client';
import { type BundleDetailsState } from './detail-store.ts';
type Translate = PropsLocale<'pluginManager'>['t'];
/** What the section reads and calls; the page passes them from its injected face. */
export interface BundleDetailSectionProps {
    readonly name: string;
    readonly version: string | undefined;
    /** Whether the bundle's files are unavailable, so the Host reads its offered version from the npm file CDNs. */
    readonly fromNpm: boolean;
    readonly language: string;
    readonly details: BundleDetailsState;
    readonly t: Translate;
    readonly load: (name: string, version: string | undefined, language: string, fromNpm: boolean) => void;
    readonly retry: (name: string, version: string | undefined, language: string, fromNpm: boolean) => void;
    readonly image: (name: string, document: string, destination: string, fromNpm: boolean) => string | undefined;
}
/** A single relative Markdown image lifted out of a bundle's detail document for the hero preview. */
export interface BundleDocumentImage {
    readonly src: string;
    readonly alt: string;
}
/**
 * Resolve a document consisting only of one relative Markdown image for the hero.
 * @param props - the same Host-owned document and image resolver used by the overview.
 * @returns the resolved image URL and alt text, or undefined for other document forms or unavailable reads.
 */
export declare function bundleDocumentImage(props: BundleDetailSectionProps): BundleDocumentImage | undefined;
/**
 * Whether the bundle has Overview content to show below the hero (a document with content or an error state to retry).
 * A document consisting solely of one image is omitted when that image already appears in the hero preview.
 * Other documents, including third-party bundle documents, remain in Overview.
 * @param props - the bundle detail state and image resolver.
 * @param hasHeroPreview - whether this detail page already displays a hero preview.
 * @returns `true` when the Overview tab should be displayed.
 */
export declare function bundleDocumentHasOverview(props: BundleDetailSectionProps, hasHeroPreview: boolean): boolean;
/**
 * Read and render a bundle's detail document in the active language; relative images load from the Host beside it.
 * @param props - the bundle, the language, the reads, and the page's callbacks.
 * @returns the section, or null when the bundle has no document.
 */
export declare function BundleDetailSection(props: BundleDetailSectionProps): ReactNode;
export {};
//# sourceMappingURL=BundleDetailSection.d.ts.map