import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** PDF page presentation; binary content and tab information come from the document owner. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelsPerInch } from 'pdfjs-dist';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { openPdf } from './runtime.js';
import { PdfWorkerFailure } from './errors.js';
import { PreviewViewer } from './viewer.js';
import css from './PdfBody.module.css';
const DEFAULT_PDF_VIEW = { position: { page: 1 } };
const FIT_WIDTH = { kind: 'fit-width' };
/** Document background kept visible beside a fitted page: 12px on each side. */
const SIDE_INSETS = 24;
/**
 * Present a PDF with tab-local viewing preferences and component-owned rendering resources.
 * @param props - complete bytes, framework-owned tab/store/locale seats, and main-bundle loading content.
 * @returns the PDF reader.
 */
export function PdfBody(props) {
    const { tab } = props.useTabInfo();
    const view = props.useStore(state => state.byTab[tab.id] ?? DEFAULT_PDF_VIEW);
    const data = props.content.kind === 'bytes' ? props.content.data : undefined;
    const [load, setLoad] = useState();
    const [attempt, setAttempt] = useState(0);
    const host = useRef(null);
    const viewer = useRef(undefined);
    const { retainTab, actions, t, ZoomViewport } = props;
    const preference = view.zoom ?? FIT_WIDTH;
    const labels = {
        controls: t('zoomControls'), menu: t('zoomMenu'), out: t('zoomOut'), into: t('zoomIn'),
        fitWidth: t('zoomFitWidth'), value: percent => t('zoomValue', { percent }),
    };
    const pageLabel = useCallback((page) => t('pageImage', { page }), [t]);
    const failedPageLabel = useCallback((page) => t('pageFailed', { page }), [t]);
    const latest = useRef({ position: view.position, pageLabel, failedPageLabel });
    latest.current = { position: view.position, pageLabel, failedPageLabel };
    const positionChanged = useCallback((position) => {
        actions.position(tab.id, position);
    }, [actions, tab.id]);
    const pageFailed = useCallback((page) => {
        actions.failPage(tab.id, page);
    }, [actions, tab.id]);
    const setPreference = useCallback((value) => {
        // Choosing Fit width sets the scale that fits the page in view. Only a tab without a chosen scale
        // keeps fitting its first page as the pane resizes. Before that page's dimensions load there is nothing to fit.
        const scale = value.kind === 'fixed' ? value.scale : viewer.current?.fitZoom(SIDE_INSETS);
        if (scale !== undefined)
            actions.zoom(tab.id, { kind: 'fixed', scale });
    }, [actions, tab.id]);
    const retry = useCallback(() => { setAttempt(value => value + 1); }, []);
    useEffect(() => { viewer.current?.labelPages(pageLabel, failedPageLabel); }, [pageLabel, failedPageLabel]);
    useEffect(() => { retainTab(tab.id, tab.signal); }, [retainTab, tab.id, tab.signal]);
    useEffect(() => {
        if (data === undefined || tab.signal.aborted)
            return;
        const lifetime = new AbortController();
        const signal = AbortSignal.any([lifetime.signal, tab.signal]);
        setLoad(undefined);
        actions.clearFailedPages(tab.id);
        const fail = (error) => {
            if (signal.aborted)
                return;
            lifetime.abort();
            setLoad({ kind: 'failed', data, error });
        };
        const session = openPdf(data, signal, fail);
        signal.addEventListener('abort', () => {
            viewer.current?.destroy();
            viewer.current = undefined;
            actions.clearFailedPages(tab.id);
            void session.dispose();
        }, { once: true });
        void session.document.then(async (document) => {
            signal.throwIfAborted();
            const savedPosition = latest.current.position;
            const targetPage = Math.min(savedPosition.page, document.numPages);
            // PDF.js caches loaded pages. Preload the saved target page in parallel so pagesinit sizes it on first paint.
            const firstRequest = document.getPage(1);
            const targetOutcome = targetPage > 1
                ? (await Promise.allSettled([firstRequest, document.getPage(targetPage)]))[1]
                : undefined;
            const first = await firstRequest;
            signal.throwIfAborted();
            let initialPage;
            if (targetOutcome !== undefined) {
                initialPage = targetOutcome.status === 'fulfilled' ? targetOutcome.value : 'failed';
            }
            const { width } = first.getViewport({ scale: PixelsPerInch.PDF_TO_CSS_UNITS });
            setLoad({
                kind: 'loaded', data, width,
                applyZoom(zoom, options) {
                    if (signal.aborted)
                        return;
                    if (viewer.current !== undefined) {
                        viewer.current.applyZoom(zoom, options);
                        return;
                    }
                    // The viewport supplies its first measured zoom after its DOM ref is attached.
                    viewer.current = new PreviewViewer(host.current, document, {
                        pageLabel: latest.current.pageLabel, failedPageLabel: latest.current.failedPageLabel,
                        position: savedPosition, ...(initialPage === undefined ? {} : { initialPage }),
                        zoom, onPosition: positionChanged, onPageFailure: pageFailed,
                    });
                },
            });
        }).catch(fail);
        return () => { lifetime.abort(); };
    }, [actions, attempt, data, pageFailed, positionChanged, tab.id, tab.signal]);
    if (data === undefined)
        return _jsx("p", { className: css.status, role: "alert", children: t('unsupported') });
    if (load?.data !== data)
        return props.loading;
    if (load.kind === 'failed') {
        return _jsxs("div", { className: css.status, role: "alert", children: [_jsx("span", { children: failureText(load.error, t) }), _jsx(Button, { size: "sm", onClick: retry, children: t('retry') })] });
    }
    return _jsx(ZoomViewport, { preference: preference, intrinsicWidth: load.width, horizontalInset: SIDE_INSETS, labels: labels, signal: tab.signal, onPreference: setPreference, applyZoom: load.applyZoom, children: _jsx("div", { ref: host, className: css.body, "data-pdf-preview": true }) });
}
function failureText(error, t) {
    if (error instanceof PdfWorkerFailure)
        return t('workerFailed');
    if (error instanceof Error && error.name === 'PasswordException')
        return t('password');
    return t('failed', { message: error instanceof Error ? error.message : String(error) });
}
//# sourceMappingURL=pdf.js.map