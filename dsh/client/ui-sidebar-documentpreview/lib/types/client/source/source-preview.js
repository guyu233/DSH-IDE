import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** File-local source controls around a read-only, incrementally loaded CodeMirror document. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { IconCheckOutlineRegular, IconCopyOutlineRegular, IconSearchOutlineRegular, Tooltip, languageForPath, writeClipboard } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { openSearchPanel } from '@codemirror/search';
import { PreviewEditor, SELECTED_MATCH_LIMIT } from "./editor.js";
import css from './SourceBody.module.css';
/**
 * Name the find shortcut for assistive technology.
 * @param shortcut - the registered find shortcut, when it is enabled.
 * @returns the `aria-keyshortcuts` value, or undefined without a shortcut.
 */
function findAriaKeys(shortcut) {
    if (shortcut === undefined)
        return undefined;
    return shortcut.modifier === 'meta' ? 'Meta+F' : 'Control+F';
}
/** Render loaded source with file-local search and copy controls.
 * @param props - source, path, locale, and document owner callbacks.
 * @returns the source editor and its controls.
 */
export function SourcePreview({ content, wrap, scrollportRef, path, t, useFindShortcut }) {
    const editor = useRef(null);
    const findShortcut = useFindShortcut(value => value);
    const [copyStatus, setCopyStatus] = useState('copy');
    const [highlightFailed, setHighlightFailed] = useState(false);
    const [selectionLimited, setSelectionLimited] = useState(false);
    const options = {
        text: content.text, wrap, path, label: t('editor'),
        phrases: {
            Find: t('find'), next: t('next'), previous: t('previous'), all: t('all'),
            'match case': t('matchCase'), regexp: t('regexp'), 'by word': t('wholeWord'), close: t('close'),
            'current match': t('currentMatch'), 'on line': t('onLine'),
        },
        onHighlightFailure: () => { setHighlightFailed(true); },
        onSelectAll: (limited) => { setSelectionLimited(limited); },
    };
    const latest = useRef(options);
    latest.current = options;
    const mount = useCallback((node) => {
        editor.current?.destroy();
        editor.current = node === null ? null : new PreviewEditor(node, latest.current);
        scrollportRef(editor.current?.view.scrollDOM ?? null, editor.current ?? undefined);
    }, [scrollportRef]);
    useEffect(() => { editor.current?.update(options); }, [content.text, wrap, t]);
    useEffect(() => {
        if (copyStatus !== 'copied')
            return;
        const timer = window.setTimeout(() => { setCopyStatus('copy'); }, 1000);
        return () => { window.clearTimeout(timer); };
    }, [copyStatus]);
    const openSearch = () => {
        /* v8 ignore next -- controls receive events only after the editor's callback ref commits. */
        if (editor.current !== null)
            openSearchPanel(editor.current.view);
    };
    return (_jsxs("div", { className: css.renderer, "data-code-preview": true, onKeyDown: (event) => {
            if (findShortcut !== undefined && (findShortcut.modifier === 'meta' ? event.metaKey : event.ctrlKey)
                && !event.altKey && !event.shiftKey && event.code === 'KeyF') {
                event.preventDefault();
                event.stopPropagation();
                openSearch();
            }
        }, children: [_jsxs("div", { className: css.toolbar, children: [_jsx("span", { className: css.language, children: languageForPath(path) }), _jsxs("div", { className: css.actions, children: [_jsx(Tooltip, { label: t('search'), shortcutKeys: findShortcut?.keys, side: "bottom", portal: true, children: _jsx("button", { type: "button", className: css.action, "aria-label": t('search'), "aria-keyshortcuts": findAriaKeys(findShortcut), onClick: openSearch, children: _jsx(IconSearchOutlineRegular, { size: 14 }) }) }), _jsx(Tooltip, { label: t(copyStatus), side: "bottom", portal: true, children: _jsx("button", { type: "button", className: css.action, "aria-label": t(copyStatus), onClick: () => {
                                        const instance = editor.current;
                                        void writeClipboard(content.text).then((ok) => {
                                            if (editor.current === instance)
                                                setCopyStatus(ok ? 'copied' : 'copyFailed');
                                        });
                                    }, children: copyStatus === 'copied' ? _jsx(IconCheckOutlineRegular, { size: 14 }) : _jsx(IconCopyOutlineRegular, { size: 14 }) }) })] })] }), !content.eof && _jsx("p", { className: css.notice, children: t('partial') }), copyStatus === 'copyFailed' && _jsx("p", { className: css.notice, role: "status", children: t('copyFailed') }), selectionLimited && _jsx("p", { className: css.notice, role: "status", children: t('selectionLimited', { count: SELECTED_MATCH_LIMIT }) }), highlightFailed && _jsx("p", { className: css.notice, role: "status", children: t('highlightFailed') }), _jsx("div", { ref: mount, className: css.editor })] }));
}
//# sourceMappingURL=source-preview.js.map