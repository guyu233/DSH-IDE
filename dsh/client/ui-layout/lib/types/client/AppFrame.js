import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Shell frame — **portal renderer** (R-16 fork of upstream `AppFrame.tsx`).
 *
 * Upstream's frame solves three CSS grid tracks and renders the columns inline.
 * In DSH-IDE the IDE workbench owns the physical boxes: an AuxiliaryBar
 * ViewPane, the editor/CanvasHost area and a right ViewPane each publish a real
 * DOM element through `__DSH_IDE_CANVAS__`. This component therefore renders no
 * grid: it portals each slot into the element the IDE handed over, and parks a
 * slot off-screen when its canvas has not been published yet (boot order is not
 * guaranteed, and a slot must never leak into the wrong document position).
 *
 * What is deliberately NOT re-implemented here: `ctx.layout`. The service face
 * (`provide('layout')`), the panel-info root hook and the shortcut registration
 * all stay in `index.ts`, unchanged from upstream. This file only consumes
 * `actions.setViewportWidth` / `actions.setSidebar`, exactly like the upstream
 * frame did — the numbers now come from the IDE canvases instead of a
 * ResizeObserver on a grid the IDE does not render.
 *
 * Geometry ownership: the IDE hosts own their canvases. This shell never writes
 * width, height, position or transform onto a canvas or its slot wrapper; it
 * only fills what it is given.
 *
 * Slots rendered (all six, unchanged from upstream): `sidebar`, `main`,
 * `rightbar`, `shell.bottom`, `shell.overlay`, `shell.leading`.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import css from './AppFrame.module.css';
const DSH_CANVAS_GLOBAL = '__DSH_IDE_CANVAS__';
const DSH_BLOCKS_GLOBAL = '__DSH_IDE_BLOCKS__';
/**
 * Publish the set of nested `[data-slot]` names under our own portal roots, so
 * the IDE chrome can reason about which blocks are mounted without scanning the
 * whole document.
 */
function publishBlocks(scopes) {
    const bridge = globalThis[DSH_BLOCKS_GLOBAL];
    if (!bridge || typeof bridge.setNames !== 'function')
        return;
    const names = new Set();
    for (const scope of scopes) {
        if (!scope)
            continue;
        for (const element of scope.querySelectorAll('[data-slot]')) {
            const slot = element.getAttribute('data-slot');
            if (slot)
                names.add(slot);
        }
    }
    bridge.setNames([...names]);
}
function getBridge() {
    const value = globalThis[DSH_CANVAS_GLOBAL];
    if (value && typeof value === 'object' && 'subscribe' in value)
        return value;
    return undefined;
}
/**
 * Wait for the Surface to publish `__DSH_IDE_CANVAS__`. A trap on assignment,
 * not an interval poll: the bridge may arrive before or after this effect runs.
 */
function whenCanvasBridge(onReady) {
    const existing = getBridge();
    if (existing) {
        onReady(existing);
        return () => { };
    }
    const g = globalThis;
    let current = g[DSH_CANVAS_GLOBAL];
    let disposed = false;
    const descriptor = Object.getOwnPropertyDescriptor(g, DSH_CANVAS_GLOBAL);
    const restore = () => {
        try {
            if (descriptor)
                Object.defineProperty(g, DSH_CANVAS_GLOBAL, descriptor);
            else {
                delete g[DSH_CANVAS_GLOBAL];
                if (current !== undefined)
                    g[DSH_CANVAS_GLOBAL] = current;
            }
        }
        catch { /* may be non-configurable after Surface installs it */ }
    };
    const notify = () => {
        if (disposed)
            return;
        const bridge = getBridge();
        if (!bridge)
            return;
        disposed = true;
        restore();
        onReady(bridge);
    };
    try {
        Object.defineProperty(g, DSH_CANVAS_GLOBAL, {
            configurable: true,
            enumerable: true,
            get: () => current,
            set: (value) => { current = value; notify(); },
        });
    }
    catch {
        return () => { };
    }
    return () => { disposed = true; restore(); };
}
/** Track one canvas kind from the IDE bridge. */
function useIdeCanvas(kind) {
    const [target, setTarget] = useState(() => getBridge()?.[kind] ?? null);
    useEffect(() => {
        let unsubscribe;
        const attach = (bridge) => {
            setTarget(bridge[kind] ?? null);
            if (unsubscribe === undefined)
                unsubscribe = bridge.subscribe(() => setTarget(bridge[kind] ?? null));
        };
        const stopWatch = whenCanvasBridge(attach);
        return () => { stopWatch(); unsubscribe?.(); };
    }, [kind]);
    return target;
}
/**
 * Measure a canvas's content width, debounced 80 ms. `fallback` is used until the
 * first non-zero measurement; `-1` marks "sidebar not measured yet".
 */
function useCanvasWidth(el, fallback) {
    const [width, setWidth] = useState(fallback);
    const lastWidth = useRef(0);
    useLayoutEffect(() => {
        if (!el) {
            lastWidth.current = fallback;
            setWidth(fallback);
            return;
        }
        const publish = (next) => { lastWidth.current = next; setWidth(next); };
        let timer;
        const schedule = (next) => {
            if (next <= 0) {
                if (timer !== undefined) {
                    window.clearTimeout(timer);
                    timer = undefined;
                }
                lastWidth.current = 0;
                setWidth(0);
                return;
            }
            if (Math.abs(next - lastWidth.current) < 1 && timer === undefined)
                return;
            if (timer !== undefined)
                window.clearTimeout(timer);
            timer = window.setTimeout(() => { timer = undefined; publish(next); }, 80);
        };
        const initial = el.clientWidth;
        if (initial > 0) {
            lastWidth.current = initial;
            setWidth(initial);
        }
        else {
            lastWidth.current = 0;
            setWidth(0);
        }
        if (typeof ResizeObserver === 'undefined')
            return;
        const observer = new ResizeObserver(entries => {
            const entry = entries.at(-1);
            if (entry !== undefined)
                schedule(entry.contentRect.width);
        });
        observer.observe(el);
        return () => {
            if (timer !== undefined)
                window.clearTimeout(timer);
            observer.disconnect();
        };
    }, [el, fallback]);
    return width;
}
/** Fill the host box exactly; never impose a size of our own. */
const canvasFillStyle = {
    width: '100%',
    height: '100%',
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    overflow: 'hidden',
    boxSizing: 'border-box',
};
/** Center panel: keyed main slot, independent of panel-id churn in the frame. */
function MainPanel(props) {
    const panelId = props.usePanelInfo(info => info.activePanelId);
    return (_jsx("div", { "data-dsh-canvas-slot-main": "", style: canvasFillStyle, children: props.renderSlot('main', {}, { entryKey: panelId ?? 'conversation' }) }));
}
/** The portal frame (see module doc). */
export function AppFrame(props) {
    const { renderSlot, usePanelInfo, actions } = props;
    const sidebarTarget = useIdeCanvas('sidebar');
    const mainTarget = useIdeCanvas('main');
    const rightbarTarget = useIdeCanvas('rightbar');
    const mainWidth = useCanvasWidth(mainTarget, 0);
    const measuredSidebarWidth = useCanvasWidth(sidebarTarget, -1);
    const rightbarWidth = useCanvasWidth(rightbarTarget, 0);
    const sidebarWidth = measuredSidebarWidth > 0 ? measuredSidebarWidth : 280;
    // Never inflate to a Desktop AppFrame floor: a fake ≥1200 forced wide-desktop
    // layout decisions inside a narrow AuxBar / EditorPane (IDE-DEF-03 / G14).
    const viewportWidth = Math.max(mainWidth > 0 ? mainWidth : 320, 320);
    const published = useRef({ viewport: -1, sidebar: -1 });
    // Report canvas geometry into the shared layout store. The service face is
    // upstream's; only the measurement source changed (canvas, not grid).
    useEffect(() => {
        if (published.current.viewport !== viewportWidth) {
            published.current.viewport = viewportWidth;
            actions.setViewportWidth(viewportWidth);
        }
        if (published.current.sidebar !== sidebarWidth) {
            published.current.sidebar = sidebarWidth;
            actions.setSidebar(Math.max(sidebarWidth, 200));
        }
    }, [actions, sidebarWidth, viewportWidth]);
    const sidebarOwner = useMemo(() => ({ collapsed: false, width: sidebarWidth, drawer: false, animating: false }), [sidebarWidth]);
    const rightbarOwner = useMemo(() => ({
        width: rightbarTarget ? Math.max(rightbarWidth, 320) : 0,
        viewportWidth,
        canShow: !!rightbarTarget,
    }), [rightbarTarget, rightbarWidth, viewportWidth]);
    const sidebar = useMemo(() => renderSlot('sidebar', sidebarOwner), [renderSlot, sidebarOwner]);
    const main = useMemo(() => _jsx(MainPanel, { usePanelInfo: usePanelInfo, renderSlot: renderSlot }), [usePanelInfo, renderSlot]);
    const rightbar = useMemo(() => renderSlot('rightbar', rightbarOwner), [renderSlot, rightbarOwner]);
    const leading = useMemo(() => renderSlot('shell.leading', {}), [renderSlot]);
    const bottom = useMemo(() => renderSlot('shell.bottom', {}), [renderSlot]);
    const overlays = useMemo(() => renderSlot('shell.overlay', {}), [renderSlot]);
    const mainSlotStyle = useMemo(() => ({ ...canvasFillStyle, position: 'relative' }), []);
    const parkStyle = {
        position: 'fixed',
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        overflow: 'hidden',
        visibility: 'hidden',
        pointerEvents: 'none',
        zIndex: -1,
    };
    const parkRef = useRef(null);
    // `__DSH_IDE_BLOCKS__`: this shell owns the portal trees, so it publishes the
    // nested slot names. Subtree observe stays on these hosts only — chrome never
    // scans the document.
    useLayoutEffect(() => {
        const scopes = [sidebarTarget, mainTarget, rightbarTarget, parkRef.current];
        const publish = () => publishBlocks(scopes);
        publish();
        if (typeof MutationObserver === 'undefined')
            return;
        const observer = new MutationObserver(publish);
        for (const scope of scopes)
            if (scope)
                observer.observe(scope, { childList: true, subtree: true });
        return () => { observer.disconnect(); };
    }, [sidebarTarget, mainTarget, rightbarTarget]);
    return (_jsxs(_Fragment, { children: [sidebarTarget
                ? createPortal(_jsx("div", { className: css.fill, "data-dsh-canvas-slot": "sidebar", "data-slot": "sidebar", style: canvasFillStyle, children: sidebar }), sidebarTarget)
                : null, mainTarget
                ? createPortal(_jsx("div", { className: css.fill, "data-dsh-canvas-slot": "main", "data-slot": "main", style: mainSlotStyle, onPointerOverCapture: event => {
                        const trigger = event.target?.closest('[data-sidebar-right-expand]');
                        if (trigger === null || trigger === undefined)
                            return;
                        const label = 'Open conversation sidebar';
                        if (trigger.getAttribute('aria-label') !== label) {
                            trigger.setAttribute('aria-label', label);
                            trigger.setAttribute('title', label);
                        }
                    }, onClickCapture: event => {
                        // Header right-panel glyph → session sidebar ViewPane (not the official rightbar).
                        const trigger = event.target?.closest('[data-sidebar-right-expand]');
                        if (trigger === null || trigger === undefined)
                            return;
                        event.preventDefault();
                        event.stopPropagation();
                        window.dispatchEvent(new CustomEvent('dsh-ide:toggle-sidebar-panel'));
                    }, children: main }), mainTarget)
                : null, rightbarTarget
                ? createPortal(_jsx("div", { className: css.fill, "data-dsh-canvas-slot": "rightbar", "data-slot": "rightbar", style: canvasFillStyle, children: rightbar }), rightbarTarget)
                : null, _jsxs("div", { ref: parkRef, "data-dsh-shell-park": "", style: parkStyle, children: [!sidebarTarget ? _jsx("div", { "data-dsh-canvas-slot": "sidebar-park", children: sidebar }) : null, !mainTarget ? _jsx("div", { "data-dsh-canvas-slot": "main-park", children: main }) : null, !rightbarTarget ? _jsx("div", { "data-dsh-canvas-slot": "rightbar-park", children: rightbar }) : null, leading, bottom, overlays] })] }));
}
//# sourceMappingURL=AppFrame.js.map