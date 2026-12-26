import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Fragment, createElement, useCallback, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { normalizeUri } from 'micromark-util-sanitize-uri';
import { FenceCodeBlock, FenceMathBlock } from './FenceBlocks.js';
import { isExplicitFilePath, parseFileLink } from './file-link.js';
import { renderTexToReact } from './katex.js';
import { LinkIconMedium, classifyLinkPath } from '../LinkIcon.js';
import { useMarkdownDelegate } from './MarkdownDelegate.js';
import { HoverCard } from '../HoverCard.js';
import { DraggableImage } from '../DraggableImage.js';
import { ImageLightbox } from '../ImageLightbox.js';
import { ImagePreview } from '../ImagePreview.js';
import { FenceSourceContext, useMarkdownNodeRef, } from './range-to-markdown.js';
import css from './MarkdownText.module.css';
function sanitizeUrl(url) {
    if (isExplicitFilePath(url))
        return '';
    try {
        switch (new URL(url).protocol) {
            case 'javascript:':
            case 'vbscript:':
            case 'data:':
            case 'blob:':
                return '';
            default:
                return url;
        }
    }
    catch {
        // Relative and otherwise unparsable destinations are disallowed alongside
        // disallowed protocols; new URL() has no other failure mode for strings.
        return '';
    }
}
function remoteImageUrl(url) {
    try {
        const protocol = new URL(url).protocol;
        return protocol === 'http:' || protocol === 'https:' ? url : undefined;
    }
    catch {
        // Same single failure mode as above: not an absolute URL.
        return undefined;
    }
}
/** Authenticated Host media routes as the Desktop application addresses them. */
const DESKTOP_MEDIA_ROUTES = [
    'dsh-app://app/api/file?', 'dsh-app://app/api/plugin-market/detail-file?', 'dsh-app://app/api/plugin-manager/detail-file?',
];
/** Rewritten images may use Web media protocols or the Desktop application's media routes. */
function vocabularyImageUrl(url) {
    try {
        const protocol = new URL(url).protocol;
        return protocol === 'http:' || protocol === 'https:' || protocol === 'blob:' || protocol === 'data:'
            || DESKTOP_MEDIA_ROUTES.some(route => url.startsWith(route))
            ? url
            : undefined;
    }
    catch {
        // A vocabulary result must be an absolute URL; anything else stays a miss.
        return undefined;
    }
}
/**
 * The displayable source for one image destination: absolute HTTP(S) as
 * authored, otherwise the context's local-path vocabulary when it vouches for
 * the destination. Either miss leaves the authored fallback (alt text) to the
 * caller.
 * @param url - The authored markdown destination.
 * @param pathImages - Rewriting vocabulary, when the render pass has one.
 * @param load - The mounted image's load number for rewritten URLs.
 * @returns The displayable image URL, or undefined.
 */
function imageSource(url, pathImages, load) {
    const remote = remoteImageUrl(sanitizeUrl(normalizeUri(url)));
    if (remote !== undefined)
        return remote;
    const rewritten = pathImages?.resolve(url);
    const allowed = rewritten === undefined ? undefined : vocabularyImageUrl(rewritten);
    return allowed === undefined ? undefined : freshImageUrl(allowed, load);
}
// A module counter, not useId: useId derives from tree position, so images at
// the same position in two sessions would share a URL.
let imageLoads = 0;
const nextImageLoad = () => ++imageLoads;
/**
 * Tag a Host file-route image URL with its mount's load number. Browsers reuse
 * a same-URL image within one document despite `no-store`, so without the tag
 * a newly rendered image of a rewritten file would show the earlier bytes.
 * @param url - Absolute resolved image URL; URLs outside the `api/file` route stay unchanged.
 * @param load - Number allocated once per mounted image or file link.
 * @returns The URL with a `load` query parameter, or the unchanged URL.
 */
function freshImageUrl(url, load) {
    let fresh;
    try {
        fresh = new URL(url);
    }
    catch {
        return url;
    } // Only an unparsable owner-supplied URL throws; it is emitted as before.
    if (!fresh.pathname.endsWith('/api/file'))
        return url;
    // Appending preserves the resolver's existing query encoding.
    fresh.search = `${fresh.search === '' ? '?' : `${fresh.search}&`}load=${load}`;
    return fresh.href;
}
/**
 * Create an empty {@link ReferenceTargets}.
 * @returns Fresh empty maps.
 */
export function createReferenceTargets() {
    return { definitions: new Map(), footnotes: new Map() };
}
/**
 * Record every definition and footnote definition under `nodes` into
 * `targets`, depth-first, keeping the first definition per identifier.
 * @param nodes - Subtrees to walk (top-level blocks or any nested children).
 * @param targets - Accumulator, typically shared across incremental segments.
 */
export function collectReferenceTargets(nodes, targets) {
    for (const node of nodes) {
        if (node.type === 'definition') {
            const id = node.identifier.toUpperCase();
            if (!targets.definitions.has(id))
                targets.definitions.set(id, node);
        }
        else if (node.type === 'footnoteDefinition') {
            const id = node.identifier.toUpperCase();
            if (!targets.footnotes.has(id))
                targets.footnotes.set(id, node);
        }
        if ('children' in node)
            collectReferenceTargets(node.children, targets);
    }
}
/**
 * Render top-level blocks. Nodes that render nothing (definitions, unmapped
 * types) are dropped rather than kept as null placeholders, matching the
 * replaced pipeline's child lists so separator newlines land identically.
 * @param blocks - Blocks with their stream-stable render keys.
 * @param context - The pass state; footnote numbering mutates in document order.
 * @returns One React node per rendered block.
 */
export function renderBlocks(blocks, context) {
    return blocks
        .map(block => renderNode(block.node, block.key, context))
        .filter(element => element !== null);
}
/**
 * Interleave the newline text nodes the replaced pipeline emitted between
 * block-level children. They are invisible between elements but coalesce
 * into adjacent literal raw-HTML text, where the DOM parity fixtures pin
 * them.
 * @param elements - Rendered block children with empty renders already dropped.
 * @param edges - Also emit the leading and trailing newline (hast's loose wrap).
 * @returns The interleaved children.
 */
export function wrapBlockChildren(elements, edges) {
    const wrapped = [];
    for (const element of elements) {
        if (edges || wrapped.length > 0)
            wrapped.push('\n');
        wrapped.push(element);
    }
    if (edges && elements.length > 0)
        wrapped.push('\n');
    return wrapped;
}
/** Render container children into {@link BlockEntry} values, dropping empty renders. */
function renderBlockEntries(blocks, context) {
    const entries = [];
    for (const [index, block] of blocks.entries()) {
        if (block.type === 'paragraph') {
            entries.push({ paragraph: renderChildren(block.children, context) });
        }
        else {
            const element = renderNode(block, index, context);
            if (element !== null)
                entries.push({ element });
        }
    }
    return entries;
}
function renderChildren(nodes, context) {
    return nodes.map((node, index) => renderNode(node, index, context));
}
function renderNode(node, key, context) {
    switch (node.type) {
        case 'text':
            return node.value;
        case 'paragraph':
            return _jsx("p", { children: renderChildren(node.children, context) }, key);
        case 'heading':
            return createElement(`h${node.depth}`, { key }, ...renderChildren(node.children, context));
        case 'blockquote':
            return (_jsx("blockquote", { children: wrapBlockChildren(renderChildren(node.children, { ...context, inBlockquote: true }).filter(child => child !== null), true) }, key));
        case 'thematicBreak':
            return _jsx("hr", {}, key);
        case 'break':
            // The replaced pipeline emitted a newline text node after each <br>.
            return _jsxs(Fragment, { children: [_jsx("br", {}), '\n'] }, key);
        case 'strong':
            return _jsx("strong", { children: renderChildren(node.children, context) }, key);
        case 'emphasis':
            return _jsx("em", { children: renderChildren(node.children, context) }, key);
        case 'delete':
            return _jsx("del", { children: renderChildren(node.children, context) }, key);
        case 'inlineCode': {
            // Parity with mdast-util-to-hast: inline code renders line endings as spaces.
            const value = node.value.replace(/\r?\n|\r/g, ' ');
            // An inline-code token that is entirely an absolute HTTP(S) URL keeps
            // its code chrome and gains the same safe external anchor as a link;
            // commands, partial URLs, and other schemes stay inert. The value is
            // authored text, not a parsed destination, so no normalizeUri: port,
            // path, and query render unchanged.
            const href = inlineCodeHttpUrl(value);
            if (href !== undefined) {
                return _jsx("code", { children: renderSafeLink(href, [value], 'link', true, href, context.textInteractionSource === true) }, key);
            }
            // A token the owner's file-mention vocabulary recognizes opens that
            // file; the resolver, not this renderer, decides what names a file.
            // Inside an anchor the token stays inert — a button cannot nest there.
            const mention = context.inLink === true ? undefined : context.fileMentions?.resolve(value);
            if (mention !== undefined) {
                return (_jsx("code", { children: _jsx(InlineCodeFileMention, { value: value, mention: mention }) }, key));
            }
            return _jsx("code", { children: value }, key);
        }
        case 'html':
            // No HTML parser enters the pipeline: raw HTML is literal text, or nothing where the owner omits it.
            return context.omitHtml ? null : node.value;
        case 'code':
            return renderCode(node, key, context);
        case 'math':
            return _jsx(Fragment, { children: renderTexToReact(node.value, true) }, key);
        case 'inlineMath':
            return _jsx(Fragment, { children: renderTexToReact(node.value, false) }, key);
        case 'list':
            return renderList(node, key, context);
        case 'listItem':
            // Reachable only in hand-built trees: the grammar emits items inside lists.
            return renderListItem(node, listItemLoose(node), key, context);
        case 'table':
            return renderTable(node, key, context);
        case 'link':
            return renderAnchor(node.url, renderChildren(node.children, { ...context, inLink: true }), key, !anchorWrapsOnlyImages(node.children), context.streaming, context.textInteractionSource === true);
        case 'linkReference':
            return renderLinkReference(node, key, context);
        case 'image':
            return renderImage(node.url, node.alt ?? '', key, context);
        case 'imageReference':
            return renderImageReference(node, key, context);
        case 'footnoteReference':
            return renderFootnoteReference(node, key, context);
        case 'definition':
        case 'footnoteDefinition':
            // Targets render elsewhere: definitions resolve references in place;
            // footnote bodies render in the trailing section.
            return null;
        default:
            // Documented default for the merge-extensible union: node types without
            // a mapping (tableRow/tableCell outside a table, frontmatter, future
            // grammar contributions) render nothing.
            return null;
    }
}
function EmptyFencePre({ authoredLang, meta }) {
    const nodeMeta = useMemo(() => ({ kind: 'fence', lang: authoredLang, meta, code: '' }), [authoredLang, meta]);
    const preRef = useMarkdownNodeRef(nodeMeta);
    return (_jsx("pre", { ref: preRef, children: _jsx("code", { className: authoredLang === undefined ? undefined : `language-${authoredLang}` }) }));
}
function renderCode(node, key, context) {
    const language = node.lang ?? undefined;
    const meta = node.meta ?? undefined;
    if (node.value === '') {
        // Parity: the replaced pipeline kept the stock <pre> for an empty fence.
        return _jsx(EmptyFencePre, { authoredLang: language, meta: meta }, key);
    }
    // The replaced pipeline recovered the grammar id from the hast class with
    // /language-([\w-]+)/, which truncates at the first non-word character.
    const lang = language === undefined ? undefined : /^[\w-]+/.exec(language)?.[0];
    // Streaming keys are source offsets, stable while the fence grows, so the
    // block instance (and its incremental highlight session) survives every
    // chunk. A fence whose info string is still mid-chunk has no content yet and
    // took the empty-fence arm above, so `lang` here is final.
    if (lang === undefined) {
        return (_jsx(FenceSourceContext.Provider, { value: { lang: language, meta, code: node.value }, children: _jsx(FenceCodeBlock, { code: node.value, streaming: context.streaming, labels: context.labels.code }) }, key));
    }
    return (_jsx(MarkdownFenceSeat, { lang: lang, authoredLang: language, meta: meta, code: node.value, streaming: context.streaming, labels: context.labels.code }, key));
}
/**
 * One fence whose language is final: the delegate's renderer when the owner
 * supplies one, otherwise the built-in math and code blocks. Reading the
 * delegate in this Component rather than in the render pass lets cached
 * streaming elements follow a provider change.
 */
function MarkdownFenceSeat({ lang, authoredLang, meta, code, streaming, labels }) {
    const { renderCode } = useMarkdownDelegate();
    const sourceMeta = useMemo(() => ({ lang: authoredLang, meta, code }), [authoredLang, meta, code]);
    const fenceNodeMeta = useMemo(() => ({ kind: 'fence', lang: authoredLang, meta, code }), [authoredLang, meta, code]);
    const fenceRef = useMarkdownNodeRef(fenceNodeMeta);
    if (renderCode !== undefined) {
        // The seat box spaces the fence among its siblings, so the delegate's blocks carry no margins of their own.
        return (_jsx(FenceSourceContext.Provider, { value: sourceMeta, children: _jsx("div", { ref: fenceRef, className: css.fenceSeat, children: renderCode({ lang: lang.toLowerCase(), code, streaming, meta }) }) }));
    }
    // ```math fences render as display TeX once settled; while streaming they stay literal.
    if (!streaming && lang === 'math')
        return _jsx(FenceMathBlock, { code: code });
    return (_jsx(FenceSourceContext.Provider, { value: sourceMeta, children: _jsx(FenceCodeBlock, { lang: lang, code: code, streaming: streaming, labels: labels }) }));
}
/** A list is loose when it or any of its items is spread; every item then keeps its paragraphs. */
function listLoose(list) {
    return (list.spread ?? false) || list.children.some(listItemLoose);
}
function listItemLoose(item) {
    return item.spread ?? item.children.length > 1;
}
function renderList(node, key, context) {
    const loose = listLoose(node);
    const properties = {};
    if (typeof node.start === 'number' && node.start !== 1)
        properties.start = node.start;
    if (node.children.some(item => typeof item.checked === 'boolean')) {
        properties.className = 'contains-task-list';
    }
    return createElement(node.ordered === true ? 'ol' : 'ul', { key, ...properties }, ...node.children.map((item, index) => renderListItem(item, loose, index, context)));
}
function renderListItem(item, loose, key, context) {
    const entries = renderBlockEntries(item.children, context);
    const task = typeof item.checked === 'boolean';
    if (task) {
        const checkbox = _jsx("input", { type: "checkbox", checked: item.checked === true, disabled: true }, "task-checkbox");
        const head = entries[0];
        if (head !== undefined && 'paragraph' in head) {
            head.paragraph = head.paragraph.length > 0 ? [checkbox, ' ', ...head.paragraph] : [checkbox];
        }
        else {
            entries.unshift({ paragraph: [checkbox] });
        }
    }
    // Newline placement and tight-paragraph unwrapping mirror
    // mdast-util-to-hast's list-item handler: a newline before every child
    // except a tight leading paragraph, and after a trailing non-paragraph
    // (or any trailing child when loose).
    const parts = [];
    for (const [index, entry] of entries.entries()) {
        const isParagraph = 'paragraph' in entry;
        if (loose || index !== 0 || !isParagraph)
            parts.push('\n');
        if (!isParagraph)
            parts.push(entry.element);
        else if (loose)
            parts.push(_jsx("p", { children: entry.paragraph }, `p-${index}`));
        else
            parts.push(_jsx(Fragment, { children: entry.paragraph }, `p-${index}`));
    }
    const tail = entries[entries.length - 1];
    if (tail !== undefined && (loose || !('paragraph' in tail)))
        parts.push('\n');
    return (_jsx("li", { className: task ? 'task-list-item' : undefined, children: parts }, key));
}
function renderTable(node, key, context) {
    const align = node.align ?? null;
    const [headRow, ...bodyRows] = node.children;
    const columns = align === null ? headRow?.children.length ?? 0 : align.length;
    // The stable `md-table-wide` hook lets hosts style comparison tables.
    // Narrower tables and tables inside blockquotes use the fill layout.
    const wide = columns >= 4 && context.inBlockquote !== true;
    return (_jsx("div", { className: clsx(css.tableScroll, wide ? 'md-table-wide' : css.tableFill), tabIndex: wide ? 0 : undefined, children: _jsxs("table", { children: [headRow !== undefined && _jsx("thead", { children: renderTableRow(headRow, 'th', align, 0, context) }), bodyRows.length > 0 && (_jsx("tbody", { children: bodyRows.map((row, index) => renderTableRow(row, 'td', align, index + 1, context)) }))] }) }, key));
}
function renderTableRow(row, cellTag, align, key, context) {
    // With column alignment present, every row renders exactly one cell per
    // column, padding or truncating the row (mdast-util-to-hast parity).
    const length = align === null ? row.children.length : align.length;
    const cells = [];
    for (let index = 0; index < length; index++) {
        const cell = row.children[index];
        const alignValue = align?.[index];
        cells.push(createElement(cellTag, 
        // hast-util-to-jsx-runtime's default tableCellAlignToStyle turned the
        // deprecated align attribute into an inline style; keep that DOM.
        { key: index, style: alignValue == null ? undefined : { textAlign: alignValue } }, ...(cell === undefined ? [] : renderChildren(cell.children, context))));
    }
    return _jsx("tr", { children: cells }, key);
}
/**
 * True when an anchor's markdown children are all images, so the anchor is a
 * clickable picture (badge, thumbnail): the leading URL glyph would dangle
 * beside the image instead of leading link text, so those anchors skip it.
 */
function anchorWrapsOnlyImages(children) {
    return children.length > 0 && children.every(child => child.type === 'image' || child.type === 'imageReference');
}
function useSelectionClickGuard() {
    const originRef = useRef(null);
    const onPointerDown = useCallback((event) => {
        originRef.current = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    }, []);
    const shouldSuppressClick = useCallback((element, event) => {
        const origin = originRef.current;
        originRef.current = null;
        if (event.detail > 1)
            return true;
        if (event.detail === 0)
            return false;
        if (origin !== null && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 4)
            return true;
        return element.ownerDocument.getSelection()?.isCollapsed === false;
    }, []);
    return { onPointerDown, shouldSuppressClick };
}
function InlineCodeFileMention({ value, mention }) {
    const { onPointerDown, shouldSuppressClick } = useSelectionClickGuard();
    return (_jsxs("button", { type: "button", className: css.fileMention, title: mention.title, "aria-label": mention.label, onPointerDown: onPointerDown, onClick: (event) => {
            if (shouldSuppressClick(event.currentTarget, event))
                return;
            mention.open();
        }, ...mention.contextMenuProps, children: [_jsx(LinkIconMedium, { kind: classifyLinkPath(value), className: css.linkIcon }), value] }));
}
/** Anchor over a safe absolute href, with optional owner navigation for HTTP(S). */
function renderSafeLink(href, children, key, glyph, authoredUrl, textInteractionSource) {
    const safeHref = sanitizeUrl(href);
    if (safeHref === '')
        return _jsx(Fragment, { children: children }, key);
    return (_jsx(MarkdownAnchor, { href: safeHref, authoredUrl: authoredUrl, glyph: glyph, textInteractionSource: textInteractionSource, children: children }, key));
}
function MarkdownAnchor({ href, authoredUrl, glyph, textInteractionSource, children }) {
    const { openExternalLink, getTriggerProps } = useMarkdownDelegate();
    const external = ['http:', 'https:'].includes(new URL(href).protocol);
    const open = external ? openExternalLink : undefined;
    const linkMeta = useMemo(() => ({ kind: 'link', url: authoredUrl }), [authoredUrl]);
    const anchorRef = useMarkdownNodeRef(linkMeta);
    const preventLinkDrag = textInteractionSource && glyph;
    const { onPointerDown, shouldSuppressClick } = useSelectionClickGuard();
    return (_jsxs("a", { ref: anchorRef, href: href, draggable: preventLinkDrag ? false : undefined, ...external ? getTriggerProps?.({ kind: 'url', url: href }) : {}, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}), onPointerDown: onPointerDown, onDragStart: (event) => {
            if (event.target instanceof HTMLImageElement)
                return;
            event.preventDefault();
        }, onClick: (event) => {
            if (shouldSuppressClick(event.currentTarget, event)) {
                event.preventDefault();
                return;
            }
            if (open === undefined || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                return;
            event.preventDefault();
            open(href);
        }, children: [glyph && _jsx(LinkIconMedium, { kind: "url", href: href, className: css.linkIcon }), children] }));
}
/** Local destinations use the scoped file delegate after settlement. */
function renderAnchor(url, children, key, glyph = true, streaming = false, textInteractionSource = false) {
    const file = parseFileLink(url);
    if (file !== undefined) {
        if (streaming)
            return _jsx(Fragment, { children: children }, key);
        return (_jsx(MarkdownFileLink, { file: file, destination: url, glyph: glyph, textInteractionSource: textInteractionSource, children: children }, key));
    }
    return renderSafeLink(normalizeUri(url), children, key, glyph, url, textInteractionSource);
}
function MarkdownFileLink({ file, destination, glyph, textInteractionSource, children }) {
    const { openFile, fileImages, getTriggerProps } = useMarkdownDelegate();
    const [load] = useState(nextImageLoad);
    const linkMeta = useMemo(() => ({ kind: 'link', url: destination }), [destination]);
    const linkRef = useMarkdownNodeRef(linkMeta);
    const { onPointerDown, shouldSuppressClick } = useSelectionClickGuard();
    if (openFile === undefined) {
        return textInteractionSource ? _jsx("span", { ref: linkRef, children: children }) : _jsx(_Fragment, { children: children });
    }
    // Pure-image anchors already contain their preview and keep one navigation target.
    const preview = glyph && classifyLinkPath(file.path) === 'image' ? fileImages : undefined;
    const resolved = preview?.resolve(file.path);
    const src = resolved === undefined ? undefined : freshImageUrl(resolved, load);
    const anchor = (_jsxs("button", { ref: linkRef, type: "button", className: clsx(css.fileMention, css.fileLink), title: src === undefined ? file.path : undefined, ...getTriggerProps?.({ kind: 'file', ...file }), onPointerDown: onPointerDown, onClick: (event) => {
            if (shouldSuppressClick(event.currentTarget, event))
                return;
            openFile(file.path, file.line === undefined ? undefined : { line: file.line });
        }, children: [glyph && _jsx(LinkIconMedium, { kind: classifyLinkPath(file.path), className: css.linkIcon }), children] }));
    if (src === undefined || preview === undefined)
        return anchor;
    return _jsx(HoverCard, { inline: true, anchor: anchor, content: _jsxs(_Fragment, { children: [_jsx(ImagePreview, { src: src, alt: file.path, loadingLabel: preview.labels.loading, failedLabel: preview.labels.failed }), _jsx("span", { className: css.previewName, children: file.path.split(/[\\/]/u).pop() })] }) });
}
/**
 * The complete inline-code value when it is exactly an absolute HTTP(S) URL
 * (no surrounding whitespace); anything else stays inert code.
 */
function inlineCodeHttpUrl(value) {
    if (value.trim() !== value)
        return undefined;
    try {
        const protocol = new URL(value).protocol;
        return protocol === 'http:' || protocol === 'https:' ? value : undefined;
    }
    catch {
        // Not an absolute URL at all — the only way new URL() rejects a string.
        return undefined;
    }
}
function renderImage(url, alt, key, context) {
    return _jsx(MarkdownImage, { destination: url, alt: alt, pathImages: context.pathImages, streaming: context.streaming, inLink: context.inLink === true }, `${key}:${url}`);
}
function MarkdownImage({ destination, alt, pathImages, streaming, inLink }) {
    const { fileImages } = useMarkdownDelegate();
    const [load] = useState(nextImageLoad);
    const imageMeta = useMemo(() => ({ kind: 'image', alt, url: destination }), [alt, destination]);
    const fallbackRef = useMarkdownNodeRef(imageMeta);
    const file = streaming ? undefined : parseFileLink(destination);
    const resolved = file === undefined ? undefined : fileImages?.resolve(file.path);
    const src = resolved === undefined ? imageSource(destination, pathImages, load) : freshImageUrl(resolved, load);
    if (src === undefined)
        return _jsx("span", { ref: fallbackRef, className: css.imageAlt, children: alt });
    return _jsx(LoadedMarkdownImage, { src: src, alt: alt, destination: destination, preview: inLink ? undefined : fileImages }, src);
}
function LoadedMarkdownImage({ src, alt, destination, preview }) {
    const { getTriggerProps } = useMarkdownDelegate();
    const [failed, setFailed] = useState(false);
    const [open, setOpen] = useState(false);
    const close = useCallback(() => { setOpen(false); }, []);
    const imageMeta = useMemo(() => ({ kind: 'image', alt, url: destination }), [alt, destination]);
    const imageRef = useMarkdownNodeRef(imageMeta);
    if (failed)
        return _jsxs("span", { ref: imageRef, className: css.imageAlt, children: [preview === undefined ? '' : `${preview.labels.failed} · `, alt || destination] });
    const file = parseFileLink(destination);
    const contextMenuProps = getTriggerProps?.({ kind: 'image', url: src, ...(file === undefined ? {} : { path: file.path }) });
    const imageProps = { className: css.image, src, alt, onError: () => { setFailed(true); },
        loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' };
    if (preview === undefined)
        return _jsx("img", { ref: imageRef, ...imageProps, ...contextMenuProps });
    const localFileName = file?.path.split(/[\\/]/u).at(-1);
    const urlFileName = destination.split('/').at(-1)?.split(/[?#]/u)[0];
    const exportName = localFileName || urlFileName || 'image';
    const img = _jsx(DraggableImage, { fileDrag: preview.fileDrag, ...imageProps, resourceAddress: file === undefined ? undefined : preview.resourceAddress?.(file.path), name: exportName });
    return _jsxs(_Fragment, { children: [_jsx("button", { ref: imageRef, type: "button", className: css.imageButton, title: preview.labels.open, ...contextMenuProps, "aria-label": alt ? `${preview.labels.open}: ${alt}` : preview.labels.open, onClick: () => { setOpen(true); }, children: img }), open && _jsx(ImageLightbox, { src: src, alt: alt, labels: preview.labels, onClose: close, contextMenuProps: contextMenuProps })] });
}
/** The bracketed source text a reference reverts to when its definition is missing. */
function referenceSuffix(node) {
    if (node.referenceType === 'collapsed')
        return '][]';
    if (node.referenceType === 'full')
        return `][${node.label ?? node.identifier}]`;
    return ']';
}
function renderLinkReference(node, key, context) {
    const definition = context.targets.definitions.get(node.identifier.toUpperCase());
    if (definition === undefined) {
        // The grammar only emits references whose definitions exist somewhere in
        // the same parse, but incremental segments and hand-built trees may still
        // present unresolved ones: revert to the bracketed source text — which is
        // not an anchor, so mentions inside it stay live.
        return _jsxs(Fragment, { children: ['[', renderChildren(node.children, context), referenceSuffix(node)] }, key);
    }
    const rendered = renderChildren(node.children, { ...context, inLink: true });
    return renderAnchor(definition.url, rendered, key, !anchorWrapsOnlyImages(node.children), context.streaming, context.textInteractionSource === true);
}
function renderImageReference(node, key, context) {
    const definition = context.targets.definitions.get(node.identifier.toUpperCase());
    if (definition === undefined)
        return `![${node.alt ?? ''}${referenceSuffix(node)}`;
    return renderImage(definition.url, node.alt ?? '', key, context);
}
function renderFootnoteReference(node, key, context) {
    const id = node.identifier.toUpperCase();
    const seen = context.footnoteCounts.get(id);
    if (seen === undefined)
        context.footnoteOrder.push(id);
    context.footnoteCounts.set(id, (seen ?? 0) + 1);
    // The in-page anchor is not an absolute URL, so only the numbered
    // superscript renders (matching the replaced pipeline's unwrapped link).
    return _jsx("sup", { children: String(context.footnoteOrder.indexOf(id) + 1) }, key);
}
/**
 * Render the trailing footnote section for every footnote referenced during
 * the pass, in first-reference order, with one plain-text back-reference
 * marker per rendered reference.
 * @param context - The pass state after all blocks rendered.
 * @returns The section, or null when no referenced footnote has a definition.
 */
export function renderFootnoteSection(context) {
    const items = [];
    for (const id of context.footnoteOrder) {
        const definition = context.targets.footnotes.get(id);
        if (definition === undefined)
            continue;
        const count = context.footnoteCounts.get(id) ?? 0;
        const backrefs = [];
        for (let reference = 1; reference <= count; reference++) {
            if (backrefs.length > 0)
                backrefs.push(' ');
            backrefs.push('↩');
            if (reference > 1)
                backrefs.push(_jsx("sup", { children: String(reference) }, `re-${reference}`));
        }
        const entries = renderBlockEntries(definition.children, context);
        const tail = entries[entries.length - 1];
        const body = entries.map((entry, index) => ('paragraph' in entry
            ? (_jsxs("p", { children: [entry.paragraph, entry === tail && _jsxs(_Fragment, { children: [' ', backrefs] })] }, `p-${index}`))
            : entry.element));
        // Without a trailing paragraph the back-references join the block list
        // itself (and pick up the wrap newlines), as in the replaced pipeline.
        if (tail === undefined || !('paragraph' in tail))
            body.push(...backrefs);
        items.push(_jsx("li", { id: `user-content-fn-${normalizeUri(id.toLowerCase())}`, children: wrapBlockChildren(body, true) }, id));
    }
    if (items.length === 0)
        return null;
    return (_jsxs("section", { "data-footnotes": true, className: "footnotes", children: [_jsx("h2", { id: "footnote-label", className: "sr-only", children: context.labels.footnotes }), _jsx("ol", { children: items })] }, "footnotes"));
}
//# sourceMappingURL=render.js.map