import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Shared zoom viewport, gesture handling, anchoring, and fit-width measurement. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DOCUMENT_ZOOM, ZoomControls } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { FIT_WIDTH } from './types.js';
import css from './ZoomViewport.module.css';
const PINCH_SETTLE_DELAY_MS = 120;
const CONTROLS_HIDE_DELAY_MS = 420;
const CONTROLS_REVEAL_HEIGHT_PX = 72;
/** Matches PDF.js `PDFViewer.updateScale` lower clamp so gesture scaling stays in sync with rendered scale. */
const MIN_GESTURE_SCALE = 0.1;
function wheelDeltaUnit(deltaMode, viewportHeight) {
    if (deltaMode === WheelEvent.DOM_DELTA_LINE)
        return 16;
    if (deltaMode === WheelEvent.DOM_DELTA_PAGE)
        return viewportHeight;
    return 1;
}
function minimumZoom(current, rendererGesture) {
    return rendererGesture ? Math.min(DOCUMENT_ZOOM.minimum, Math.max(MIN_GESTURE_SCALE, current)) : DOCUMENT_ZOOM.minimum;
}
function pointerAnchor(clientX, clientY) {
    const lookup = Reflect.get(document, 'elementFromPoint');
    if (typeof lookup !== 'function')
        return undefined;
    const hit = Reflect.apply(lookup, document, [clientX, clientY]);
    const surface = hit?.closest('[data-document-zoom-surface]');
    if (surface == null)
        return undefined;
    const bounds = surface.getBoundingClientRect();
    return { surface, x: clientX - bounds.left, y: clientY - bounds.top, clientX, clientY };
}
/** @returns an actual-size scale that only shrinks content wider than the viewport. */
export function fitWidthZoom(viewportWidth, intrinsicWidth, horizontalInset = 0) {
    if (intrinsicWidth === undefined || intrinsicWidth <= 0)
        return 1;
    return Math.min(1, Math.max(1, viewportWidth - horizontalInset) / intrinsicWidth);
}
/**
 * Keep zoom controls and trackpad gestures independent from document rendering.
 * @param props - renderer content, intrinsic width, tab preference, and localized labels.
 * @returns the owned scrollport and floating zoom controls.
 */
export function ZoomViewport(props) {
    const { applyZoom } = props;
    const [viewportWidth, setViewportWidth] = useState(0);
    const [controlsVisible, setControlsVisible] = useState(false);
    const [pinching, setPinching] = useState(false);
    const fitZoom = fitWidthZoom(viewportWidth, props.intrinsicWidth, props.horizontalInset);
    const zoom = props.preference.kind === 'fit-width' ? fitZoom : props.preference.scale;
    const zoomRef = useRef(zoom);
    const modeRef = useRef(props.preference.kind);
    const frame = useRef(null);
    const scrollport = useRef(null);
    const controls = useRef(null);
    const pinchZoomRef = useRef(undefined);
    const pinchTimer = useRef(undefined);
    const controlsHideTimer = useRef(undefined);
    const pointerInRevealZone = useRef(false);
    const controlsActive = useRef(false);
    const clearControlsHide = useCallback(() => {
        clearTimeout(controlsHideTimer.current);
        controlsHideTimer.current = undefined;
    }, []);
    const showControls = useCallback(() => {
        clearControlsHide();
        setControlsVisible(true);
    }, [clearControlsHide]);
    const scheduleControlsHide = useCallback(() => {
        clearControlsHide();
        if (pointerInRevealZone.current || controlsActive.current || pinchTimer.current !== undefined)
            return;
        controlsHideTimer.current = setTimeout(() => {
            controlsHideTimer.current = undefined;
            setControlsVisible(false);
        }, CONTROLS_HIDE_DELAY_MS);
    }, [clearControlsHide]);
    const handleControlsActive = useCallback((active) => {
        controlsActive.current = active;
        if (active)
            showControls();
        else
            scheduleControlsHide();
    }, [scheduleControlsHide, showControls]);
    const handlePointerMove = useCallback((event) => {
        const inRevealZone = event.pointerType === 'mouse'
            && event.clientY >= event.currentTarget.getBoundingClientRect().bottom - CONTROLS_REVEAL_HEIGHT_PX;
        pointerInRevealZone.current = inRevealZone;
        if (inRevealZone)
            showControls();
        else
            scheduleControlsHide();
    }, [scheduleControlsHide, showControls]);
    const handlePointerLeave = useCallback(() => {
        pointerInRevealZone.current = false;
        scheduleControlsHide();
    }, [scheduleControlsHide]);
    const display = useCallback((next, mode, origin) => {
        zoomRef.current = next;
        modeRef.current = mode;
        frame.current?.setAttribute('data-document-zoom-mode', mode);
        controls.current?.showZoom(next);
        if (applyZoom === undefined)
            frame.current?.style.setProperty('--document-zoom', String(next));
        else if (origin === undefined)
            applyZoom(next, { autoFit: mode === 'fit-width' });
        else
            applyZoom(next, { origin });
    }, [applyZoom]);
    const showZoom = useCallback((next, origin) => {
        const node = scrollport.current;
        const previous = zoomRef.current;
        const minimum = minimumZoom(previous, applyZoom !== undefined && origin !== undefined);
        next = Math.min(DOCUMENT_ZOOM.maximum, Math.max(minimum, next));
        // The viewer rounds gesture scales to whole percentages. Keep the next step and saved zoom in sync.
        if (applyZoom !== undefined && origin !== undefined)
            next = Math.round(next * 100) / 100;
        if (next === previous)
            return previous;
        if (applyZoom !== undefined) {
            display(next, 'fixed', origin);
            return next;
        }
        const bounds = node.getBoundingClientRect();
        const x = origin === undefined ? node.clientWidth / 2 : origin.clientX - bounds.left;
        const y = origin === undefined ? node.clientHeight / 2 : origin.clientY - bounds.top;
        const anchor = pointerAnchor(bounds.left + x, bounds.top + y);
        const previousScrollLeft = node.scrollLeft;
        const previousScrollTop = node.scrollTop;
        const ratio = next / previous;
        display(next, 'fixed');
        if (anchor === undefined) {
            node.scrollLeft = (previousScrollLeft + x) * ratio - x;
            node.scrollTop = (previousScrollTop + y) * ratio - y;
        }
        else {
            const nextBounds = anchor.surface.getBoundingClientRect();
            node.scrollLeft += nextBounds.left + anchor.x * ratio - anchor.clientX;
            node.scrollTop += nextBounds.top + anchor.y * ratio - anchor.clientY;
        }
        return next;
    }, [applyZoom, display]);
    const setZoom = useCallback((next) => {
        clearTimeout(pinchTimer.current);
        pinchTimer.current = undefined;
        pinchZoomRef.current = undefined;
        setPinching(false);
        props.onPreference({ kind: 'fixed', scale: showZoom(next) });
    }, [props.onPreference, showZoom]);
    const fitWidth = useCallback(() => {
        // The owner decides what fits. An unsettled pinch first returns to the committed scale.
        if (pinchTimer.current !== undefined) {
            clearTimeout(pinchTimer.current);
            pinchTimer.current = undefined;
            pinchZoomRef.current = undefined;
            setPinching(false);
            display(zoom, props.preference.kind);
        }
        props.onPreference(FIT_WIDTH);
    }, [display, props.onPreference, props.preference.kind, zoom]);
    useLayoutEffect(() => {
        const node = scrollport.current;
        const measure = () => { setViewportWidth(node.clientWidth); };
        measure();
        if (typeof ResizeObserver === 'undefined')
            return;
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => { observer.disconnect(); };
    }, []);
    const measurable = applyZoom === undefined || viewportWidth > 0;
    useEffect(() => {
        if (pinchTimer.current === undefined && measurable)
            display(zoom, props.preference.kind);
    }, [display, measurable, props.preference.kind, zoom]);
    useEffect(() => {
        const node = scrollport.current;
        const clearPendingPinch = () => {
            clearTimeout(pinchTimer.current);
            pinchTimer.current = undefined;
            pinchZoomRef.current = undefined;
            clearControlsHide();
        };
        const abortPinch = () => {
            clearPendingPinch();
            setPinching(false);
        };
        const wheel = (event) => {
            if (!event.ctrlKey || props.signal.aborted)
                return;
            event.preventDefault();
            showControls();
            const unit = wheelDeltaUnit(event.deltaMode, node.clientHeight);
            const delta = Math.max(-40, Math.min(40, event.deltaY * unit));
            const base = pinchZoomRef.current ?? zoomRef.current;
            // When an ultra-wide PDF page is fitted below 25%, pinching out must not jump up to 25%.
            if (applyZoom !== undefined && delta > 0 && base <= DOCUMENT_ZOOM.minimum) {
                scheduleControlsHide();
                return;
            }
            const minScale = minimumZoom(zoomRef.current, applyZoom !== undefined);
            // Accumulate the unrounded target across consecutive gesture events so small deltas at low
            // zoom still cross percentage boundaries instead of rounding back to the same step.
            const target = Math.min(DOCUMENT_ZOOM.maximum, Math.max(minScale, base * Math.exp(-delta * 0.01)));
            pinchZoomRef.current = target;
            showZoom(target, { clientX: event.clientX, clientY: event.clientY });
            setPinching(true);
            clearTimeout(pinchTimer.current);
            pinchTimer.current = setTimeout(() => {
                pinchTimer.current = undefined;
                pinchZoomRef.current = undefined;
                setPinching(false);
                props.onPreference({ kind: 'fixed', scale: zoomRef.current });
                scheduleControlsHide();
            }, PINCH_SETTLE_DELAY_MS);
        };
        node.addEventListener('wheel', wheel, { passive: false });
        props.signal.addEventListener('abort', abortPinch, { once: true });
        return () => {
            node.removeEventListener('wheel', wheel);
            props.signal.removeEventListener('abort', abortPinch);
            clearPendingPinch();
        };
    }, [applyZoom, clearControlsHide, props.onPreference, props.signal, scheduleControlsHide, showControls, showZoom]);
    return _jsxs("section", { ref: frame, className: css.frame, "data-document-zoom-frame": true, "data-document-zoom-mode": modeRef.current, style: { '--document-zoom': applyZoom === undefined ? zoomRef.current : undefined,
            '--document-zoom-reveal-height': `${String(CONTROLS_REVEAL_HEIGHT_PX)}px` }, onPointerMove: handlePointerMove, onPointerLeave: handlePointerLeave, children: [_jsx("div", { ref: scrollport, className: css.scrollport, "data-document-zoom-scrollport": true, children: props.children }), _jsx("div", { className: css.revealZone, "data-document-zoom-reveal-zone": true, "aria-hidden": "true" }), props.intrinsicWidth !== undefined && _jsx(ZoomControls, { ref: controls, zoom: zoomRef.current, 
                // An unsettled pinch has left Fit width; otherwise the committed preference decides.
                fit: { label: props.labels.fitWidth, onSelect: fitWidth,
                    selected: !pinching && props.preference.kind === 'fit-width' }, labels: props.labels, visible: controlsVisible, onZoom: setZoom, onActiveChange: handleControlsActive })] });
}
/** Shared surface class for actual-size and fit-width layout. */
export const zoomSurfaceClass = css.surface;
//# sourceMappingURL=ZoomViewport.js.map