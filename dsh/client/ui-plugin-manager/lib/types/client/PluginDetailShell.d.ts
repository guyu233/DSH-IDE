/**
 * Shared unified detail hero and reusable `plugins.detail.shell` Component Factory.
 * Both `PackageDetail` (in `PluginManagerPage.tsx`) and external `plugins.section.detail` contributors
 * share this single hero, 16:9 preview stage, and facts-block implementation.
 */
import { type ReactNode } from 'react';
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { BundleDocumentImage } from './BundleDetailSection.tsx';
import type { Translate } from './presentation.ts';
/** Icon size for detail hero and card artwork. */
export declare const CARD_ARTWORK_SIZE = 36;
/** Icon size for bundle row artwork. */
export declare const ROW_ARTWORK_SIZE = 30;
/**
 * Manifest images remain isolated from the page DOM; a failed decode keeps the position's default artwork.
 * @param props - optional image URL, row variant flag, and rendered icon size in pixels.
 * @returns the rendered `<img>` or fallback artwork SVG.
 */
export declare function PackageArtwork({ src, row, size }: {
    readonly src: string | undefined;
    readonly row?: boolean;
    readonly size?: number;
}): ReactNode;
/**
 * Inline 16:9 feature preview with loading skeleton and error fallback.
 * @param props - image URL and alt text, plugin title, and translator.
 * @returns the preview stage element.
 */
export declare function BundleFeaturePreview({ image, title, t }: {
    readonly image: BundleDocumentImage;
    readonly title: string;
    readonly t: Translate;
}): ReactNode;
/**
 * Shared two-column detail hero (identity column + optional 16:9 feature preview).
 * @param props - icon URL, title, optional badges/description/actions/preview, and translator.
 * @returns the hero grid element.
 */
export declare function PluginDetailHero({ iconSrc, hasError, title, badges, description, actions, preview, previewKey, t }: {
    readonly iconSrc: string | undefined;
    readonly title: string;
    readonly badges?: ReactNode;
    readonly description?: string | undefined;
    readonly actions?: ReactNode;
    readonly preview?: BundleDocumentImage | undefined;
    readonly previewKey?: string | undefined;
    readonly hasError?: boolean;
    readonly t: Translate;
}): ReactNode;
/**
 * Registered `plugins.detail.shell` Component Factory for external `plugins.section.detail` contributors.
 * Renders the unified detail hero, optional inline notice, and optional right-aligned facts block.
 * @param props - shell input data/callbacks and the `pluginManager` translator.
 * @returns the unified detail shell element.
 */
export declare function PluginDetailShell(props: FactoryComponentPropsOf<'plugins.detail.shell'>): ReactNode;
//# sourceMappingURL=PluginDetailShell.d.ts.map