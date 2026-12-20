import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Three-column shell frame, registered into the built-in 'root' slot (the web
 * shell renders only 'root'). Owns the grid tracks (sidebar | center |
 * rightbar), the drag handles (pointer capture + rAF throttle), the column
 * solve (columns.ts), and the child-slot render decisions: the sidebar slot
 * receives live parameters from that solve. The root-scoped main slot selects
 * the Conversation or a global panel. Each column occupant owns its Session
 * binding and reports the geometry it needs.
 *
 * The right column is a track, not a box: its occupant draws its panel anchored
 * to the frame's right edge at the resolved normal width, and the
 * track only decides whether the centre makes room for it. The occupant reports
 * shown/track/fullscreen through `ctx.layout`; fullscreen keeps the reported
 * track but hides the outer resize handle. Everything arrives through the framework
 * shares — zero cordis or framework imports, zero self-made hooks.
 *
 * DSH-IDE (WB-Q4/Q13): this frame is the embedded host box the Workbench places
 * in the Auxiliary Bar ViewPane. Its own ResizeObserver supplies the real box
 * geometry for the sidebar / conversation columns. Only the `rightbar` slot is
 * portalled: the IDE hosts it as an editor tab (`__DSH_IDE_CANVAS__.rightbar`)
 * and the frame measures that editor canvas for the occupant's width. There is
 * no park host and no fake viewport floor.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CENTER_MIN, clampWidth, computeColumns, RIGHTBAR_DEFAULT_RATIO, RIGHTBAR_MAX_RATIO, RIGHTBAR_MIN, SIDEBAR_AUTO_COLLAPSE, SIDEBAR_COLLAPSED, SIDEBAR_DEFAULT, SIDEBAR_DRAWER_BREAKPOINT } from "./columns.js";
import css from './AppFrame.module.css';
function getCanvasBridge() {
    const value = globalThis.__DSH_IDE_CANVAS__;
    return value && typeof value === 'object' && 'subscribe' in value ? value : undefined;
}
/**
 * Wait for the IDE canvas bridge when it is not installed yet. The bridge is
 * normally published by the surface service before boot; this trap keeps the
 * editor-tab seat working when a host boots it later.
 */
function whenCanvasBridge(onReady) {
    const existing = getCanvasBridge();
    if (existing) {
        onReady(existing);
        return () => { };
    }
    const g = globalThis;
    let current = g.__DSH_IDE_CANVAS__;
    let disposed = false;
    const descriptor = Object.getOwnPropertyDescriptor(g, '__DSH_IDE_CANVAS__');
    const restore = () => {
        try {
            if (descriptor)
                Object.defineProperty(g, '__DSH_IDE_CANVAS__', descriptor);
            else {
                delete g.__DSH_IDE_CANVAS__;
                if (current !== undefined)
                    g.__DSH_IDE_CANVAS__ = current;
            }
        }
        catch { /* may be non-configurable after the surface installs it */ }
    };
    try {
        Object.defineProperty(g, '__DSH_IDE_CANVAS__', {
            configurable: true,
            enumerable: true,
            get: () => current,
            set: (value) => {
                current = value;
                if (disposed)
                    return;
                const bridge = getCanvasBridge();
                if (!bridge)
                    return;
                disposed = true;
                restore();
                onReady(bridge);
            },
        });
    }
    catch {
        return () => { };
    }
    return () => { disposed = true; restore(); };
}
/** Track the IDE editor-tab canvas that hosts the `rightbar` slot. */
function useRightbarTarget() {
    const [target, setTarget] = useState(() => getCanvasBridge()?.rightbar ?? null);
    useEffect(() => {
        let unsubscribe;
        const attach = (bridge) => {
            setTarget(bridge.rightbar ?? null);
            if (unsubscribe === undefined)
                unsubscribe = bridge.subscribe?.(() => setTarget(bridge.rightbar ?? null));
        };
        const stopWatch = whenCanvasBridge(attach);
        return () => { stopWatch(); unsubscribe?.(); };
    }, []);
    return target;
}
/** Measure the real editor canvas handed over by the Workbench (0 until mounted). */
function useCanvasWidth(el) {
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        if (!el) {
            setWidth(0);
            return;
        }
        const measure = () => {
            const next = Math.round(el.getBoundingClientRect().width);
            setWidth(previous => previous === next ? previous : next);
        };
        measure();
        if (typeof ResizeObserver === 'undefined')
            return;
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [el]);
    return width;
}
/**
 * Inert attribute props. React 18 forwards `inert` only as a string, and React 19 treats an empty
 * string as false; a non-empty string sets the attribute under both. Typed `object` because React 18's
 * DOM types omit `inert` and React 19's declare it boolean.
 */
function inertProps(inert) {
    return inert ? { inert: 'inert' } : {};
}
/** Center column grid item (session-body building block). */
function CenterColumn(props) {
    return _jsx("div", { className: css.centerCol, ...inertProps(props.inert), children: props.children });
}
/** Subscribe to the main key without subscribing the column frame to each panel id. */
function MainPanel({ usePanelInfo, renderSlot }) {
    const panelId = usePanelInfo(info => info.activePanelId);
    return _jsx("div", { className: css.mainPanel, "data-global-panel": panelId !== null || undefined, children: renderSlot('main', {}, { entryKey: panelId ?? 'conversation' }) });
}
/**
 * Right column grid item. Zero-width unless the occupant asked for a track; the
 * occupant's panel is positioned against the column's right edge, which never
 * moves, so it can hang over the centre when there is no track.
 */
function RightbarColumn(props) {
    return _jsx("div", { className: css.rightbarCol, "data-rightbar-col": true, ...inertProps(props.inert), children: props.children });
}
/**
 * One drag handle: pointer capture, rAF-throttled dx reports against the drag-start origin.
 * A press that never leaves its origin reports nothing, so it cannot replace a
 * width preference with the rendered drag base.
 * `side` keys the hover-reveal CSS to the owning column.
 */
function DragHandle(props) {
    const [dragging, setDragging] = useState(false);
    const origin = useRef(0);
    const latest = useRef(0);
    const moved = useRef(false);
    const frame = useRef(null);
    const capture = useRef(null);
    const callbacks = useRef({ onStart: props.onStart, onDrag: props.onDrag, onEnd: props.onEnd });
    callbacks.current = { onStart: props.onStart, onDrag: props.onDrag, onEnd: props.onEnd };
    const endDrag = useCallback(() => {
        const active = capture.current;
        if (active === null)
            return;
        capture.current = null;
        if (frame.current !== null) {
            cancelAnimationFrame(frame.current);
            frame.current = null;
        }
        if (active.element.hasPointerCapture(active.id))
            active.element.releasePointerCapture(active.id);
        setDragging(false);
        callbacks.current.onEnd();
    }, []);
    useEffect(() => endDrag, [endDrag]);
    const onPointerDown = useCallback((e) => {
        if (e.button !== 0 || capture.current !== null)
            return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        capture.current = { element: e.currentTarget, id: e.pointerId };
        origin.current = e.clientX;
        latest.current = e.clientX;
        moved.current = false;
        callbacks.current.onStart();
        setDragging(true);
    }, []);
    const onPointerMove = useCallback((e) => {
        if (capture.current?.id !== e.pointerId)
            return;
        latest.current = e.clientX;
        if (e.clientX !== origin.current)
            moved.current = true;
        if (!moved.current)
            return;
        frame.current ??= requestAnimationFrame(() => {
            frame.current = null;
            callbacks.current.onDrag(latest.current - origin.current);
        });
    }, []);
    const onPointerUp = useCallback((e) => {
        if (capture.current?.id !== e.pointerId)
            return;
        if (moved.current || e.clientX !== origin.current)
            callbacks.current.onDrag(e.clientX - origin.current);
        endDrag();
    }, [endDrag]);
    const onPointerCancel = useCallback((e) => {
        if (capture.current?.id === e.pointerId)
            endDrag();
    }, [endDrag]);
    return (_jsx("div", { className: css.handle, style: { left: props.left }, "data-side": props.side, "data-dragging": dragging || undefined, onPointerDown: onPointerDown, onPointerMove: onPointerMove, onPointerUp: onPointerUp, onPointerCancel: onPointerCancel, onLostPointerCapture: onPointerCancel }));
}
/** The three-column frame (see module doc). */
export function AppFrame({ useStore, usePanelInfo, useFoldedLandscape, useSidebarOccupied, actions, renderSlot, }) {
    const layoutInfo = useStore(state => state.layoutInfo);
    const frameRef = useRef(null);
    const viewport = layoutInfo.viewportWidth;
    const foldedLandscape = useFoldedLandscape(matches => matches);
    const sidebarOccupied = useSidebarOccupied(occupied => occupied);
    // The Workbench hosts the rightbar surface as an editor tab. While that
    // editor canvas is available the frame does not reserve a right track; the
    // occupant is measured from the real editor box instead.
    const rightbarTarget = useRightbarTarget();
    const rightbarCanvasWidth = useCanvasWidth(rightbarTarget);
    const rightbarHosted = rightbarTarget !== null;
    // Track the frame's own box (not the window): rAF-throttled ResizeObserver.
    useLayoutEffect(() => {
        const el = frameRef.current;
        /* v8 ignore next -- the ref is always attached by effect time: the frame div renders unconditionally. */
        if (el === null)
            return;
        let raf = null;
        let disposed = false;
        const measure = () => {
            const width = el.getBoundingClientRect().width;
            if (width > 0)
                actions.setViewportWidth(width);
        };
        measure();
        const observer = new ResizeObserver(() => {
            if (disposed)
                return;
            raf ??= requestAnimationFrame(() => {
                raf = null;
                measure();
            });
        });
        observer.observe(el);
        return () => {
            disposed = true;
            observer.disconnect();
            if (raf !== null)
                cancelAnimationFrame(raf);
        };
    }, [actions]);
    const narrow = viewport < SIDEBAR_AUTO_COLLAPSE;
    const windowsTitlebar = document.documentElement.hasAttribute('data-windows-titlebar');
    const drawer = sidebarOccupied && viewport < SIDEBAR_DRAWER_BREAKPOINT && !windowsTitlebar;
    const centeredSidebar = foldedLandscape && viewport >= SIDEBAR_DRAWER_BREAKPOINT;
    const sidebarCollapsed = !sidebarOccupied || (narrow ? !layoutInfo.narrowExpanded : layoutInfo.sidebar === 0);
    const drawerOpen = drawer && !sidebarCollapsed;
    // Entering drawer mode from a collapsed rail hides the backing immediately.
    const [sidebarTransition, setSidebarTransition] = useState({ drawer, collapsed: sidebarCollapsed, instant: true });
    if (sidebarTransition.drawer !== drawer || sidebarTransition.collapsed !== sidebarCollapsed) {
        setSidebarTransition({ drawer, collapsed: sidebarCollapsed, instant: drawer && sidebarCollapsed && sidebarTransition.collapsed });
    }
    const sidebarPreference = sidebarCollapsed
        ? 0
        : layoutInfo.sidebar === 0 ? SIDEBAR_DEFAULT : layoutInfo.sidebar;
    const rightbarPreference = layoutInfo.rightbar ?? viewport * RIGHTBAR_DEFAULT_RATIO;
    const rightbarTrackPreference = rightbarHosted ? 0 : rightbarPreference;
    // Desktop reopen controls occupy the frame's shell.leading seat (macOS) or
    // the Windows caption row; neither platform keeps an icon rail.
    const darwin = document.documentElement.dataset.platform === 'darwin';
    const collapsedWidth = !sidebarOccupied || drawer || darwin || windowsTitlebar ? 0 : SIDEBAR_COLLAPSED;
    // Opening on a narrow frame collapses the left sidebar. Eligibility must
    // include that space before the occupant's first shown report arrives.
    const normal = computeColumns(viewport, !layoutInfo.rightbarShown && narrow ? 0 : sidebarPreference, rightbarTrackPreference, collapsedWidth, centeredSidebar);
    const cols = computeColumns(viewport, drawer ? 0 : sidebarPreference, !rightbarHosted && layoutInfo.rightbarTrack ? rightbarPreference : 0, collapsedWidth, centeredSidebar);
    const colsRef = useRef(cols);
    colsRef.current = cols;
    const rightbarWidth = useRef(normal.rightbar);
    rightbarWidth.current = normal.rightbar;
    // The drag base is the rendered width captured at drag start (grabbing a
    // concession-clamped panel must not jump back to the stored preference);
    // it stays frozen for the whole gesture so dx deltas do not compound.
    const sidebarBase = useRef(0);
    const rightbarBase = useRef(0);
    // Track-level transitions pause for the whole gesture: eased tracks would
    // detach the column edge from the pointer (AppFrame.module.css).
    const [dragging, setDragging] = useState(false);
    // Track easing is scoped to discrete open/close and fold changes: data-animating
    // goes up when the sidebar presentation or the rightbar track flips and comes down
    // at transition end (timeout as the reduced-motion/covered-frame fallback).
    // Steady-state viewport updates stay instant (AppFrame.module.css), and so
    // does a toggle arriving together with a viewport change — that is the
    // responsive auto-collapse firing mid window-resize, where easing would
    // chase the live window edge. The counter restarts the settle window when a
    // re-toggle interrupts a running transition.
    const [animating, setAnimating] = useState(0);
    const trackToggle = `${sidebarCollapsed}:${layoutInfo.rightbarTrack}:${centeredSidebar}`;
    const previousToggle = useRef(trackToggle);
    const previousViewport = useRef(viewport);
    // Arm the transition before child layout effects measure the new column widths.
    const animateTracks = previousViewport.current === viewport && (animating > 0 || previousToggle.current !== trackToggle);
    useLayoutEffect(() => {
        const viewportChanged = previousViewport.current !== viewport;
        previousViewport.current = viewport;
        if (viewportChanged) {
            previousToggle.current = trackToggle;
            setAnimating(0);
            return;
        }
        if (previousToggle.current === trackToggle)
            return;
        previousToggle.current = trackToggle;
        setAnimating(token => token + 1);
    }, [trackToggle, viewport]);
    useEffect(() => {
        if (animating === 0)
            return;
        const frame = frameRef.current;
        /* v8 ignore next -- the ref is always attached by effect time: the frame div renders unconditionally. */
        if (frame === null)
            return;
        const settle = () => { setAnimating(0); };
        const onTransitionEnd = (event) => {
            if (event.target === frame && event.propertyName === 'grid-template-columns')
                settle();
        };
        frame.addEventListener('transitionend', onTransitionEnd);
        const timer = setTimeout(settle, 600);
        return () => {
            frame.removeEventListener('transitionend', onTransitionEnd);
            clearTimeout(timer);
        };
    }, [animating]);
    const onDragEnd = useCallback(() => { setDragging(false); }, []);
    const onSidebarStart = useCallback(() => { sidebarBase.current = colsRef.current.sidebar; setDragging(true); }, []);
    const onSidebarDrag = useCallback((dx) => {
        actions.setSidebar(sidebarBase.current + dx);
    }, [actions]);
    const onRightbarStart = useCallback(() => { rightbarBase.current = rightbarWidth.current; setDragging(true); }, []);
    const onRightbarDrag = useCallback((dx) => {
        actions.setRightbar(rightbarBase.current - dx);
    }, [actions]);
    // The rendered template lets the grid solve the squeeze natively: the centre
    // declares its protected minimum and the right column bids up to the clamped
    // preference, so a window resize lands in the same layout pass as the frame
    // edge. The JS solve lags the viewport by a ResizeObserver + rAF frame; when
    // it priced the squeeze itself, the centre column absorbed each width change
    // whole and was corrected two frames later — visible jitter. cols keeps only
    // the discrete decisions (track present, collapse state) and the drag base.
    const rightbarMax = cols.rightbar === 0 ? 0 : clampWidth(rightbarPreference, RIGHTBAR_MIN, viewport * RIGHTBAR_MAX_RATIO);
    const sidebarWidth = drawer
        ? Math.min(layoutInfo.sidebar || SIDEBAR_DEFAULT, Math.max(0, viewport - 48))
        : cols.sidebar;
    const sidebarAnimating = animateTracks && !dragging;
    const sidebar = useMemo(() => renderSlot('sidebar', {
        collapsed: sidebarCollapsed,
        width: sidebarWidth,
        drawer,
        animating: sidebarAnimating,
    }), [renderSlot, sidebarCollapsed, sidebarWidth, drawer, sidebarAnimating]);
    const main = useMemo(() => (_jsx(MainPanel, { usePanelInfo: usePanelInfo, renderSlot: renderSlot })), [usePanelInfo, renderSlot]);
    const rightbarProps = rightbarHosted
        ? {
            width: rightbarCanvasWidth > 0 ? rightbarCanvasWidth : Math.max(RIGHTBAR_MIN, Math.round(viewport * RIGHTBAR_DEFAULT_RATIO)),
            // The occupant renders in the editor-tab canvas, so that box is its
            // frame width (auto-fullscreen threshold included), not the host box.
            viewportWidth: rightbarCanvasWidth > 0 ? rightbarCanvasWidth : viewport,
            canShow: true,
        }
        : { width: normal.rightbar, viewportWidth: viewport, canShow: normal.rightbar > 0 };
    const rightbar = useMemo(() => renderSlot('rightbar', rightbarProps), [renderSlot, rightbarProps.width, rightbarProps.viewportWidth, rightbarProps.canShow]);
    const overlays = useMemo(() => renderSlot('shell.overlay', {}), [renderSlot]);
    // The leading seat serves drawers and fully hidden macOS sidebars.
    // Windows native captions keep their controls in the caption row instead.
    // AppFrame.module.css reserves clearance for the seat's rendered controls.
    const leading = useMemo(() => renderSlot('shell.leading', {}), [renderSlot]);
    const leadingMounted = drawer || darwin && sidebarCollapsed;
    // DSH-IDE: the official rightbar expands inside the host grid, but the
    // Workbench hosts it as an editor tab. Ask the IDE to open that tab when the
    // occupant reports itself shown; the canvas then mounts and the portal takes
    // over. Repeated reports are idempotent (openEditor focuses the same input).
    const rightbarShown = layoutInfo.rightbarShown;
    useEffect(() => {
        if (!rightbarShown || rightbarHosted)
            return;
        try {
            ;
            globalThis.dispatchEvent?.(new CustomEvent('dsh-ide:rightbar-open', { detail: { kind: 'guide' } }));
        }
        catch {
            /* IDE bridge optional outside DSH-IDE */
        }
    }, [rightbarShown, rightbarHosted]);
    return (_jsxs("div", { ref: frameRef, className: css.frame, style: {
            ...(windowsTitlebar
                ? { '--dsh-windows-sidebar-width': `${cols.sidebar}px` } : {}),
            gridTemplateColumns: `${cols.sidebar}px minmax(${cols.rightbar === 0 ? 0 : CENTER_MIN}px, 1fr) minmax(0px, ${rightbarMax}px)`,
        }, "data-sidebar-collapsed": sidebarCollapsed || undefined, "data-sidebar-drawer": drawer || undefined, "data-sidebar-instant": drawer && sidebarCollapsed && sidebarTransition.instant || undefined, "data-rightbar-collapsed": cols.rightbar === 0 || undefined, "data-rightbar-fullscreen": layoutInfo.rightbarFullscreen || undefined, "data-rightbar-instant": layoutInfo.rightbarInstant || undefined, "data-dragging": dragging || undefined, "data-animating": animateTracks || undefined, children: [drawer && _jsx("div", { className: css.drawerMask, "data-sidebar-mask": true, "aria-hidden": "true", onClick: drawerOpen ? () => { actions.toggleSidebar(); } : undefined }), _jsx("div", { className: css.sidebarCol, style: drawer ? { width: sidebarWidth } : undefined, ...inertProps(drawer && sidebarCollapsed), children: sidebar }), _jsxs(_Fragment, { children: [_jsx(CenterColumn, { inert: drawerOpen, children: main }), _jsx(RightbarColumn, { inert: drawerOpen, children: rightbarHosted && rightbarTarget
                            ? createPortal(_jsx("div", { "data-dsh-canvas-slot": "rightbar", style: { display: 'contents' }, children: rightbar }), rightbarTarget)
                            : rightbar })] }), _jsx("div", { className: css.bottomRow, "data-shell-bottom": true, ...inertProps(drawerOpen), children: renderSlot('shell.bottom', {}) }), _jsx("div", { className: css.overlayLayer, "data-shell-overlay": true, children: overlays }), leadingMounted && (_jsx("div", { className: css.leadingSeat, "data-shell-leading": true, ...inertProps(drawerOpen), children: leading })), !drawer && !centeredSidebar && !sidebarCollapsed && _jsx(DragHandle, { side: "sidebar", left: cols.sidebar, onStart: onSidebarStart, onDrag: onSidebarDrag, onEnd: onDragEnd }), layoutInfo.rightbarShown && !layoutInfo.rightbarFullscreen && normal.rightbar > 0 && (_jsx(DragHandle, { side: "rightbar", left: viewport - normal.rightbar, onStart: onRightbarStart, onDrag: onRightbarDrag, onEnd: onDragEnd }))] }));
}
//# sourceMappingURL=AppFrame.js.map