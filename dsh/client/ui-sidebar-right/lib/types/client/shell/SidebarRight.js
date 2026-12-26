import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Keeps the docked tab tree mounted across collapse and fullscreen. The frame owns column width. Avoid
 * transformed ancestors so fixed floating panels can cross the column edge. Automatic fullscreen must
 * preserve the user's manual choice.
 * @see [Presentations](../../../README.md#presentations)
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { canSplit, dockPaneIds, DockLayout, findPaneContentTab } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import { GUIDE_KIND, isContentTab, pageAddress } from '../contract/seed.js';
import { dockLabels } from '../labels.js';
import { canCloseTab } from '../stores.js';
import { flashPane } from './flash.js';
import css from './SidebarRight.module.css';
/**
 * Whether a frame of this width presents an expanded panel fullscreen automatically.
 *
 * The threshold is the frame's drawer breakpoint, `SIDEBAR_DRAWER_BREAKPOINT` in
 * ui-layout: below it the left sidebar overlays the content instead of taking a
 * column. The value is repeated here because client feature plugins share no
 * runtime values; a unit test keeps the two equal.
 * @param viewportWidth - the frame's measured width in px.
 * @returns `true` below 768px.
 */
export function isAutoFullscreen(viewportWidth) {
    return viewportWidth < 768;
}
/** The guide tab one pane holds, if any: a pane holds at most one. */
function guideIn(layout, paneId) {
    return findPaneContentTab(layout, paneId, pageAddress(GUIDE_KIND), GUIDE_KIND);
}
/**
 * Build the kit's intent face for one session out of the store's actions.
 * @param sessionId - the session the seat draws; every action is bound to it.
 * @param actions - the seat's bound store actions.
 * @param openTab - the navigation face's `openTab`, which the strip's add control asks for a guide through.
 * @returns the intents the kit reports gestures to.
 */
export function intentsFor(sessionId, actions, openTab, closeTab, splitPane) {
    return {
        focusTab: (tabId) => { actions.focusTab(sessionId, tabId); },
        focusPane: (paneId) => { actions.focusPane(sessionId, paneId); },
        splitPane: splitPane ?? ((paneId) => { actions.splitPane(sessionId, paneId); }),
        // The guide is unique per pane: the control is drawn only while its pane
        // holds none (`canAddTab` below) and asks for one there without regard to
        // guides in other panes; the store settles the open on a guide the pane
        // already holds, so the ask is idempotent all the same.
        addTab: (paneId) => { openTab(GUIDE_KIND, { paneId, revealIfOpened: false }); },
        closeTab: closeTab ?? ((tabId) => { actions.closeTab(sessionId, tabId); }),
        duplicateTab: (tabId) => { actions.duplicateTab(sessionId, tabId); },
        floatTab: (tabId, rect) => { actions.floatTab(sessionId, tabId, rect); },
        unfloatPane: (paneId) => { actions.unfloatPane(sessionId, paneId); },
        placeTab: (tabId, toPaneId, index) => { actions.placeTab(sessionId, tabId, toPaneId, index); },
        dropTab: (tabId, paneId, zone) => { actions.dropTab(sessionId, tabId, paneId, zone); },
        moveFloat: (paneId, x, y) => { actions.moveFloat(sessionId, paneId, x, y); },
        resizeFloat: (paneId, rect) => { actions.resizeFloat(sessionId, paneId, rect); },
        resizeSplit: (splitId, sizes) => { actions.resizeSplit(sessionId, splitId, sizes); },
    };
}
function retainsBody(tab, definition) {
    return definition !== undefined && (definition.keepMounted === true || isContentTab(tab));
}
/**
 * Dispatch one tab's body or title with stable framework hooks and record lifetime.
 */
function TabSlot({ renderSlot, occurrence, useTabTypes, useTabNavigation, useStore, shortcuts, active, retainTab, tab, seat, fallback, }) {
    const { id, signal, tabActions } = occurrence(tab);
    const definition = useTabTypes(types => types.find(definition => definition.kind === tab.kind));
    const retained = seat === 'sidebar.right.pane.tab' && retainsBody(tab, definition);
    useLayoutEffect(() => retained ? retainTab(tab.id, signal) : undefined, [retained, retainTab, tab.id, signal]);
    const hookContext = useMemo(() => ({
        tabId: tab.id,
        shortcuts,
        title: seat === 'sidebar.right.pane.tab.title',
        fullscreen: false,
        active,
        signal,
        actions: tabActions,
        useStore,
        useTabNavigation,
    }), [tab.id, seat, active, signal, tabActions, useStore, useTabNavigation, shortcuts]);
    const content = renderSlot(seat, {}, { entryKey: definition?.id ?? tab.kind, fallback, hookContext });
    return seat === 'sidebar.right.pane.tab.title'
        ? _jsx("span", { className: css.tabTitle, "data-sidebar-right-tab": tab.id, "data-sidebar-right-occurrence": id, children: content }, id)
        : _jsx("div", { className: css.tabBody, "data-sidebar-right-tab": tab.id, "data-sidebar-right-occurrence": id, children: content }, id);
}
/**
 * Dispatch a tab's body to its registered type.
 *
 * A kind with no registrant is a real state, not a defect: a session log can
 * carry a tab whose type shipped in a plugin that is no longer mounted. Saying so
 * is better than an empty pane.
 */
function bodiesFor(panel) {
    const { t, ...rest } = panel;
    // Slot dispatch selects a type; the record key separates bodies of that type.
    return tab => (_jsx(TabSlot, { ...rest, tab: tab, seat: "sidebar.right.pane.tab", fallback: _jsx("p", { className: css.unavailable, "data-sidebar-right-unavailable": true, children: t('tab.unavailable') }) }, tab.id));
}
/** Dispatch a tab's title to its registered type; without one the chip shows the title captured at open time. */
function titlesFor(panel) {
    return tab => _jsx(TabSlot, { ...panel, tab: tab, seat: "sidebar.right.pane.tab.title", fallback: tab.title }, tab.id);
}
/**
 * The panel: the docked surface with the two controls in its top-right strip,
 * anchored to the frame's right edge and slid off it while collapsed.
 */
function SidebarPanel(panel) {
    const { sessionId, surface, actions, t, openTab, width, reportRoom, panelRef, useTabNavigation } = panel;
    const { expanded } = surface.layout;
    const types = panel.useTabTypes(value => value);
    const flash = panel.useFlash(value => value);
    // Each request plays at most once, and only on screen: the request current
    // when the panel mounts, or one arriving while its Session is hidden, is
    // already past. Hiding the Session ends a glow in progress.
    const played = useRef(flash?.serial);
    // The glow is DOM-only: the docking kit owns the pane elements it marks.
    useLayoutEffect(() => {
        if (flash === undefined || flash.serial === played.current)
            return undefined;
        played.current = flash.serial;
        return panel.active ? flashPane(panelRef.current, flash) : undefined;
    }, [flash, panel.active, panelRef]);
    // True from the render that opens the on-screen panel until a transition in
    // it ends, the panel closes, or it leaves the screen, which cancels the
    // slide; the stylesheet starts items mounted meanwhile at the closed position.
    const [opened, setOpened] = useState(expanded);
    const [opening, setOpening] = useState(false);
    if (opened !== expanded) {
        setOpened(expanded);
        setOpening(expanded && panel.active);
    }
    else if (opening && !panel.active) {
        setOpening(false);
    }
    const canAddTab = useCallback((paneId) => guideIn(surface.layout, paneId) === undefined, [surface.layout]);
    const canDockCloseTab = useCallback((tabId) => canCloseTab(surface, tabId), [surface]);
    const keepTabMounted = useCallback((tab) => retainsBody(tab, types.find(type => type.kind === tab.kind)), [types]);
    return (_jsx("div", { ref: panelRef, className: css.panel, style: { '--dsh-sidebar-right-panel-width': `${width}px` }, "data-sidebar-right-session": sessionId, "data-sidebar-right-open": expanded || undefined, "data-sidebar-right-opening": opening || undefined, onTransitionEnd: opening ? () => { setOpening(false); } : undefined, "aria-hidden": (!expanded && surface.layout.floats.length === 0) || undefined, children: _jsx("div", { className: css.panelBody, children: _jsx(DockLayout, { state: surface.layout, 
                // DSH-IDE: the Workbench editor tab already draws the rightbar tab
                // chrome; the nested dockkit strip must stay unmounted (wave 2).
                hideStrip: isDshIdeShell(), canSplit: canSplit(surface.layout) && dockPaneIds(surface.layout).length < 2, dropZones: "horizontal", minPaneFraction: 0.2, canAddTab: canAddTab, canCloseTab: canDockCloseTab, intents: { ...intentsFor(sessionId, actions, openTab, panel.closeTab, panel.splitPane), dropOutside: panel.dropOutside }, labels: dockLabels(t, panel.shortcuts.find(entry => entry.id === 'pane.split'), panel.shortcuts.find(entry => entry.id === 'page.close')), renderTab: bodiesFor(panel), renderTabTitle: titlesFor(panel), active: panel.active, keepMounted: keepTabMounted, useTabNavigation: useTabNavigation, getTabTriggerProps: panel.getTabTriggerProps, tabMenuOpen: panel.tabMenuOpen, onRoom: reportRoom }) }) }));
}
/**
 * The right column's occupant: stable tab containers, docked or floating.
 * While it is on screen it is also where the frame learns the panel's
 * presentation, because this is the seat that knows it. When it leaves with
 * its Session, the registration has reported the next on-screen Session's
 * presentation, or none, before React renders the change. `ctx.sidebarRight`
 * names the on-screen Session itself; this seat reports only what it renders
 * with: the room its kit measured.
 */
export function RightbarSeat({ sessionId, width, viewportWidth, canShow, useStore, actions, t, renderSlot, syncPresentation, measureRoom, openTab, closeTab, dropOutside, useContextMenu, useContextMenuTarget, useTabTypes, useTabNavigation, occurrence, retainTab, active, useShortcuts, splitPane, toggleFullscreen, useFlash, }) {
    const { getTriggerProps } = useContextMenu();
    const getTabTriggerProps = (tab, paneId, handlers) => getTriggerProps({ kind: 'tab', value: { sessionId, tab, paneId } }, handlers);
    // One store instance per session, so this map holds this session's surface.
    const tabMenuOpen = useContextMenuTarget(target => target?.kind === 'tab' && target.value.sessionId === sessionId);
    const shortcuts = useShortcuts(entries => entries);
    const surface = useStore(state => state.bySession[sessionId]);
    const shown = active && surface !== undefined && surface.layout.expanded;
    const autoFullscreen = isAutoFullscreen(viewportWidth);
    const fullscreen = autoFullscreen || surface?.layout.mode === 'fullscreen';
    const panelRef = useRef(null);
    const track = shown && !autoFullscreen;
    // A reading never re-renders anything: the service applies it when it splits.
    const reportRoom = useCallback((fits) => {
        measureRoom(paneId => fits.get(paneId)?.row !== false);
    }, [measureRoom]);
    useEffect(() => {
        if (active && surface === undefined)
            actions.open(sessionId);
    }, [actions, sessionId, surface, active]);
    useLayoutEffect(() => {
        if (shown && !fullscreen && !canShow)
            actions.setExpanded(sessionId, false);
    }, [actions, sessionId, shown, fullscreen, canShow]);
    // The open/close slide needs no pulse of its own: the shell's window drag
    // watcher (ui-web) measures the marked rows every frame the surface moves and
    // sets the recall mark itself (electron#32341).
    // Fullscreen leaves the previous column report in force until its own slide
    // completes. Normal presentation and zero-duration transitions report before paint.
    useLayoutEffect(() => {
        if (!active)
            return;
        let disposed = false;
        const reportWhenCovered = () => {
            if (disposed)
                return;
            // A shown panel renders unconditionally and attaches its ref before this effect.
            const entering = shown && fullscreen
                ? panelRef.current.getAnimations({ subtree: true }).filter(animation => 'transitionProperty' in animation && animation.transitionProperty === 'transform'
                    && animation.playState !== 'finished' && animation.playState !== 'idle')
                : [];
            if (entering.length === 0) {
                syncPresentation(sessionId, { shown, track, fullscreen });
                return;
            }
            // Cancellation can replace the transition or remove it for reduced motion.
            void Promise.allSettled(entering.map(animation => animation.finished)).then(reportWhenCovered);
        };
        reportWhenCovered();
        return () => { disposed = true; };
    }, [sessionId, shown, track, fullscreen, syncPresentation, active]);
    // A seat that unmounts while its Session stays on screen, as when it crashes,
    // hands the track back rather than leave one sized for a surface nobody draws.
    // When it leaves with its Session, the registration has already reported the
    // next presentation and drops this report.
    useLayoutEffect(() => active
        ? () => { syncPresentation(sessionId, { shown: false, track: false, fullscreen: false }); }
        : undefined, [syncPresentation, sessionId, active]);
    // The Tab domain is not synced here: the controller adopted this session's
    // store as the runtime minted it and reconciles on the store's own commits,
    // on screen or not.
    if (surface === undefined)
        return null;
    const panel = {
        sessionId, actions, t, renderSlot, surface, openTab, closeTab, dropOutside, getTabTriggerProps, tabMenuOpen,
        useTabTypes, useTabNavigation,
        useStore, useFlash, occurrence,
        fullscreen, autoFullscreen, reportRoom, active, retainTab, shortcuts, splitPane, toggleFullscreen,
    };
    return _jsx(SidebarPanel, { ...panel, width: width, panelRef: panelRef });
}
//# sourceMappingURL=SidebarRight.js.map