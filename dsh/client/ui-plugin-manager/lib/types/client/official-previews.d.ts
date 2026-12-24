/**
 * Synchronous official plugin hero-preview lookup backed by the build-time scan of
 * `<package>/docs/preview.svg` and `<package>/docs/preview.zh.svg`.
 */
/** Which convention preview files an official package ships under its `docs/` directory. */
export interface OfficialPreviewEntry {
    /** Whether `<package>/docs/preview.svg` exists. */
    readonly default?: true;
    /** Whether `<package>/docs/preview.zh.svg` exists. */
    readonly zh?: true;
}
/** Map of official package names to their available convention preview files. */
export type OfficialPreviewMap = Readonly<Record<string, OfficialPreviewEntry>>;
/** Virtual document base passed to the Host detail-file route so `preview*.svg` resolves under `docs/`. */
export declare const OFFICIAL_PREVIEW_DOCUMENT: string;
/**
 * Read the build-time generated official preview index, or an empty map on the unbundled source plane.
 * @returns the available official preview map.
 */
export declare function bundledOfficialPreviews(): OfficialPreviewMap;
/**
 * Pick the convention preview filename for an official package in the active language.
 * @param packageName - exact npm package name of an official bundle.
 * @param language - active UI language tag (e.g. `zh-CN`, `en`).
 * @param previews - official preview map; defaults to the build-time scanned index.
 * @returns `'preview.zh.svg'`, `'preview.svg'`, or `undefined` when the package ships neither.
 */
export declare function officialPreviewFile(packageName: string, language: string, previews?: OfficialPreviewMap): 'preview.svg' | 'preview.zh.svg' | undefined;
//# sourceMappingURL=official-previews.d.ts.map