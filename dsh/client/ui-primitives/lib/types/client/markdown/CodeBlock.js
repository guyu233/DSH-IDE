import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Fragment, useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import clsx from 'clsx';
import { writeClipboard } from '../clipboard.js';
import { CodeToolbar } from '../CodeToolbar.js';
import { diffFenceTokens, isDiffContent, isDiffFenceLanguage, parseDiffFence, } from './diff-fence.js';
import { StreamingHighlightSession, grammarLoadCount, highlightToHtml, subscribeGrammarLoaded, } from './highlight.js';
import { useViewportHighlighting } from './useViewportHighlighting.js';
import { useFenceSource, useMarkdownNodeRef } from './range-to-markdown.js';
import css from './CodeBlock.module.css';
/**
 * The `pre` attributes shiki's HTML arm emits for the css-variables theme,
 * mirrored so the streaming arm's tree is interchangeable with the settled
 * swap (`tests/streaming-code-block.client.spec.tsx` pins the two arms'
 * parity).
 */
const SHIKI_PRE_PROPS = {
    className: 'shiki css-variables',
    style: { backgroundColor: 'var(--shiki-background)', color: 'var(--shiki-foreground)' },
    tabIndex: 0,
};
/** Completed-line group size; React reconciles groups while the DOM remains line-for-line identical. */
const STREAMING_LINE_GROUP_SIZE = 32;
/** Line class per row kind; context rows keep the block's default ink. */
const DIFF_ROW_CLASS = {
    add: css.diffAdd,
    del: css.diffDel,
    hunk: css.diffHunk,
    meta: css.diffMeta,
    context: css.diffContext,
};
/** One diff row: optional marker column, then the body with its token colors. */
function renderDiffRow(row, index, tokens) {
    const kindClass = DIFF_ROW_CLASS[row.kind];
    return (_jsxs(Fragment, { children: [index > 0 && '\n', _jsx("span", { className: clsx('line', css.diffLine, kindClass), children: isDiffContent(row)
                    ? _jsxs(Fragment, { children: [_jsx("span", { className: css.diffMarker, children: row.marker }), tokens === undefined
                                ? row.body
                                : tokens.map((span, spanIndex) => _jsx("span", { style: span.style, children: span.text }, spanIndex))] })
                    : row.raw })] }, index));
}
function renderLine(line, index) {
    return (_jsxs(Fragment, { children: [index > 0 && '\n', _jsx("span", { className: "line", children: line.map((span, spanIndex) => _jsx("span", { style: span.style, children: span.text }, spanIndex)) })] }, index));
}
/** Header banner for a block that has no owner toolbar: the language label and the copy action. */
function CodeBanner({ lang, copied, copyLabel, copiedLabel, onCopy }) {
    return (_jsxs("div", { className: css.banner, "data-code-block-banner": true, children: [_jsx("div", { className: css.infostring, "data-text-interaction-exclude": "", children: lang ?? '' }), _jsx("div", { className: css.action, children: _jsx("button", { type: "button", className: css.copyButton, onClick: onCopy, children: copied ? copiedLabel : copyLabel }) })] }));
}
export function CodeBlock({ code, lang, diff, streaming, className, contentRef, lineNumbers = false, showHeader = true, copyLabel, copiedLabel, toolbarLabels, wrap, }) {
    const trimmed = code.endsWith('\n') ? code.slice(0, -1) : code;
    const diffRows = useMemo(() => ((diff ?? isDiffFenceLanguage(lang)) ? parseDiffFence(trimmed) : undefined), [trimmed, lang, diff]);
    const sourceLines = lineNumbers ? trimmed.split('\n') : undefined;
    const fenceSource = useFenceSource();
    const rootRef = useRef(null);
    const fenceMeta = useMemo(() => ({
        kind: 'fence',
        lang: fenceSource === null ? lang : fenceSource.lang,
        meta: fenceSource?.meta,
        code: fenceSource === null ? trimmed : fenceSource.code,
    }), [fenceSource, lang, trimmed]);
    const registerRoot = useMarkdownNodeRef(fenceMeta);
    const setRootElement = useCallback((element) => {
        rootRef.current = element;
        registerRoot(element);
    }, [registerRoot]);
    // Diff rows join the same viewport gate as grammar-highlighted fences, so an
    // off-screen fence paints its row colors without tokenizing the body.
    const highlighting = useViewportHighlighting(rootRef, diffRows === undefined ? lang : 'diff');
    // Re-render when a lazy grammar finishes loading, so a fence that showed plain
    // text while its language's grammar imported picks up highlighting. The
    // snapshot value is opaque; only its change across renders drives the memo.
    const loaded = useSyncExternalStore(subscribeGrammarLoaded, grammarLoadCount, grammarLoadCount);
    // Each file's old and new sides are tokenized separately; a growing fence
    // re-tokenizes per chunk because that grouping has no incremental path, and
    // diffs in a fence are short enough to accept it.
    const diffTokens = useMemo(() => (diffRows === undefined || !highlighting ? undefined : diffFenceTokens(diffRows)), [diffRows, highlighting, loaded]);
    // Streaming state lives in refs mutated inside the memo (the MarkdownText
    // streaming-cache pattern): the session's caches carry across chunks only
    // because the owner keys this instance stably while the fence grows.
    const sessionRef = useRef(null);
    const lineCacheRef = useRef(null);
    const settledRef = useRef(false);
    const streamedBody = useMemo(() => {
        // A diff fence draws its own rows; the session's single-language stream is unused.
        if (!highlighting || diffRows !== undefined) {
            sessionRef.current = null;
            lineCacheRef.current = null;
            settledRef.current = false;
            return undefined;
        }
        if (streaming !== true) {
            const previous = lineCacheRef.current;
            if (previous !== null && previous.code === trimmed && previous.lang === lang) {
                settledRef.current = true;
                return previous.body;
            }
            sessionRef.current = null;
            lineCacheRef.current = null;
            settledRef.current = true;
            return undefined;
        }
        if (settledRef.current) {
            sessionRef.current = null;
            lineCacheRef.current = null;
            settledRef.current = false;
        }
        sessionRef.current ??= new StreamingHighlightSession();
        const frame = sessionRef.current.updateFrame(trimmed, lang);
        if (frame === undefined) {
            lineCacheRef.current = null;
            return undefined;
        }
        const previous = lineCacheRef.current;
        if (previous?.frame === frame && previous.code === trimmed && previous.lang === lang) {
            return previous.body;
        }
        const sameGeneration = previous?.generation === frame.generation;
        const groups = sameGeneration ? [...previous.groups] : [];
        let pending = sameGeneration ? [...previous.pending] : [];
        let nextLine = sameGeneration ? previous.nextLine : 0;
        for (const line of frame.appended) {
            pending.push(renderLine(line, nextLine));
            nextLine += 1;
            if (pending.length !== STREAMING_LINE_GROUP_SIZE)
                continue;
            const start = nextLine - pending.length;
            groups.push(_jsx(Fragment, { children: pending }, start));
            pending = [];
        }
        const tail = frame.tail.map((line, index) => renderLine(line, nextLine + index));
        const tailGroup = _jsx(Fragment, { children: [...pending, ...tail] }, nextLine - pending.length);
        const body = _jsx("pre", { ...SHIKI_PRE_PROPS, children: _jsxs("code", { children: [groups, tailGroup] }) });
        lineCacheRef.current = {
            code: trimmed, lang, generation: frame.generation, frame, groups, pending, nextLine, body,
        };
        return body;
    }, [streaming, highlighting, diffRows, trimmed, lang, loaded]);
    const html = useMemo(() => (diffRows === undefined && highlighting && streaming !== true && streamedBody === undefined
        ? highlightToHtml(trimmed, lang)
        : undefined), [diffRows, streaming, highlighting, streamedBody, trimmed, lang, loaded]);
    const [copied, setCopied] = useState(false);
    const [localWrapped, setWrapped] = useState(true);
    const wrapped = wrap ?? localWrapped;
    const onCopy = useCallback(() => {
        if (copied)
            return;
        /* v8 ignore next -- both arms always mount a <pre>; trimmed is the
           typed fallback if the DOM shape ever diverges. */
        const text = rootRef.current?.querySelector('pre')?.textContent ?? trimmed;
        void writeClipboard(text).then((ok) => {
            if (!ok)
                return;
            setCopied(true);
            window.setTimeout(() => { setCopied(false); }, 1000);
        });
    }, [copied, trimmed]);
    const toggleWrapped = useCallback(() => { setWrapped(value => !value); }, []);
    // An owner-supplied `wrap` hides the toggle, so the toolbar only offers it when this block owns the state.
    const wrapToggle = wrap === undefined ? toggleWrapped : undefined;
    // shiki's HTML output is a static span tree it generated from `code` (no
    // user HTML passes through), the sanctioned innerHTML consumption path per
    // shiki's own docs.
    const body = diffRows !== undefined
        ? (_jsx("pre", { className: css.plain, children: _jsx("code", { children: diffRows.rows.map((row, index) => renderDiffRow(row, index, diffTokens?.get(index))) }) }))
        : streamedBody !== undefined
            ? streamedBody
            : html === undefined
                ? (_jsx("pre", { className: css.plain, children: _jsx("code", { children: sourceLines === undefined ? trimmed : sourceLines.map((line, index) => (_jsxs(Fragment, { children: [index > 0 && '\n', _jsx("span", { className: "line", children: line })] }, index))) }) }))
                : (_jsx("div", { dangerouslySetInnerHTML: { __html: html } }));
    return (_jsxs("div", { ref: setRootElement, className: clsx(css.block, 'md-code-block', lineNumbers && css.numbered, diffRows !== undefined && !lineNumbers && css.diffFence, toolbarLabels !== undefined && css.card, className), "data-line-numbers": lineNumbers || undefined, "data-code-wrap": toolbarLabels === undefined ? undefined : wrapped, style: sourceLines === undefined ? undefined : {
            '--dsl-code-block-line-number-width': `${Math.max(2, String(sourceLines.length).length)}ch`,
        }, children: [showHeader && _jsx("div", { className: css.bannerWrap, children: toolbarLabels !== undefined ? _jsx(CodeToolbar, { lang: lang, labels: toolbarLabels, copyLabel: copyLabel, copiedLabel: copiedLabel, copied: copied, wrapped: wrapped, onCopy: onCopy, onWrap: wrapToggle }) : _jsx(CodeBanner, { lang: lang, copied: copied, copyLabel: copyLabel, copiedLabel: copiedLabel, onCopy: onCopy }) }), _jsx("div", { ref: contentRef, className: css.content, "data-code-block-content": true, children: body })] }));
}
//# sourceMappingURL=CodeBlock.js.map