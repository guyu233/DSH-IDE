/**
 * Best-effort DOM-range-to-Markdown projection for one selectable content container
 * via `mdast-util-to-markdown` and `mdast-util-gfm`, recovering authored link
 * destinations, image targets, and un-truncated code-fence info strings from an
 * element-owned Symbol property. Like `copy-tex.ts`, rendered formulas export as `$…$` / `$$…$$`
 * without escaping literal `$` in prose or reverse-compiling TeX delimiter dialects.
 */
/** Authored fence source metadata passed from MarkdownText to nested CodeBlocks without extra DOM nodes. */
export interface FenceSourceMeta {
    readonly lang?: string | undefined;
    readonly meta?: string | undefined;
    readonly code: string;
}
/** Internal React context carrying un-truncated authored fence `lang` and `meta` to built-in or delegated CodeBlocks. */
export declare const FenceSourceContext: import("react").Context<FenceSourceMeta | null>;
/**
 * Read the enclosing Markdown fence's authored info string metadata, if rendered inside MarkdownText.
 * @returns authored fence source metadata, or null for standalone CodeBlocks.
 */
export declare function useFenceSource(): FenceSourceMeta | null;
/** Authored Markdown metadata retained off-DOM for elements whose HTML attributes omit source details. */
export type MarkdownNodeMeta = {
    readonly kind: 'link';
    readonly url: string;
} | {
    readonly kind: 'image';
    readonly alt: string;
    readonly url: string;
} | ({
    readonly kind: 'fence';
} & FenceSourceMeta);
/**
 * Bind an element's mount/unmount ref lifecycle to authored Markdown metadata,
 * deleting the entry on ref cleanup so detached elements retain no stale metadata.
 * @param meta - authored link destination, image target, or fence specification.
 * @returns React callback ref.
 */
export declare function useMarkdownNodeRef(meta: MarkdownNodeMeta): (element: Element | null) => void;
/**
 * Serialize a validated DOM range within one selection source into GFM + TeX Markdown,
 * preserving authored link destinations, fenced code languages, list markers, table
 * headers, formulas, and atomic UserText reference tokens.
 * @param source - enclosing `[data-text-interaction-source]` root element.
 * @param range - non-collapsed range contained in `source`.
 * @returns trimmed Markdown excerpt, or null when the selection contains no selectable content.
 */
export declare function rangeToMarkdown(source: HTMLElement, range: Range): string | null;
//# sourceMappingURL=range-to-markdown.d.ts.map