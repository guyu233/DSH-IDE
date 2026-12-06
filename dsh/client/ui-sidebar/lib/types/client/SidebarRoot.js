import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Sidebar shell: column geometry and global panel navigation.
 * Collapse is a slide plus crossfade:
 * content freezes at its expanded width (inline style) and fades out in place
 * while the sliding column (AppFrame grid tracks) clips it — nothing reflows
 * mid-slide. At settle the wide-only content unmounts and the upper
 * controls enter the 56px rail from the same horizontal offset (one icon each,
 * same top-down order) on one fade that ends with the slide. The bottom-pinned
 * settings control only fades. The workspace/session browsing region between
 * global panel rows and the foot is the `sidebar.workspaces` registrant's,
 * and the foot holds `sidebar.settings` plus `sidebar.footer.action`; the shell
 * hands them the wide flag (plus an expand request callback for the browser).
 * Through the browser's hookContext, the shell also hands it the scroller hook
 * that continues wheel scrolling over the sidebar viewport into its list.
 *
 * The column also owns whether the scroll regions nested in it draw a
 * scrollbar at all: the shell tracks the pointer and rebinds ui-theme's
 * scrollbar indirection away while it is elsewhere, so a list the user is not
 * pointing at carries no bar.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { FishLogo, IconAppsAddOutlineRegular, IconNewChatOutlineMedium, IconNewChatOutlineRegular, IconPanelLeftOutlineRegular, IconPinFillRegular, focusWithoutRing, isBehindModal, isDarwinDesktop, Menu, ShortcutKeys, Toast, Tooltip, useModalLayer, writeClipboard, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { FIXED_PANEL_ID } from "./panel-pins.js";
import { createScrollHandoff } from "./scroll-handoff.js";
import css from './SidebarRoot.module.css';
/** Wide-content unmount delay; matches the 150ms wide-content fade-out. */
const COLLAPSE_SETTLE_MS = 150;
/** Format complete-build metadata for the local brand badge. */
function localBuildVersion() {
    const version = process.env.DSH_CLIENT_VERSION;
    if (version === undefined)
        return undefined;
    const commit = process.env.DSH_CLIENT_COMMIT_HASH;
    return version
        + (commit === undefined ? '' : `-${commit}`)
        + (process.env.DSH_CLIENT_GIT_DIRTY === 'true' ? '-dirty' : '');
}
/** Analytics category of an official panel; other panels are never reported. */
function officialEntry(id) {
    if (id === 'plugins')
        return 'plugin';
    return id === 'schedules' ? 'cron' : undefined;
}
/** Each panel row subscribes only to its own selection state. */
function PanelRow({ id, label, wide, unpinLabel, unpinTooltip, canUnpin, usePanelInfo, selectPanel, setPinned, trackEntryClick, renderFactorySlot, }) {
    const active = usePanelInfo(info => info.activePanelId === id);
    const trailing = useId();
    return (_jsxs("div", { className: clsx(css.panelEntry, wide && css.panelEntryWide, active && css.panelEntryActive), children: [_jsx(Tooltip, { label: label, delayMs: 500, disabled: wide, children: _jsxs("button", { type: "button", className: css.panelRow, "aria-label": label, "aria-describedby": trailing, "aria-current": active ? 'page' : undefined, onClick: () => {
                        const entry = officialEntry(id);
                        if (entry !== undefined)
                            trackEntryClick({ menu_name: entry, position: 'sidebar' });
                        selectPanel(id);
                    }, children: [_jsx("span", { className: css.panelGlyph, "aria-hidden": "true", children: renderFactorySlot('sidebar.panel.icon', { id, size: wide ? 16 : 18, active }) }), wide && (_jsx("span", { className: clsx(css.panelTitle, css.wide), children: label })), _jsx("span", { id: trailing, className: css.panelTrailing, children: renderFactorySlot('sidebar.panel.trailing', { id, wide, active }) })] }) }), wide && canUnpin && _jsx(Tooltip, { label: unpinTooltip, side: "bottom", align: "end", delayMs: 500, portal: true, children: _jsx("button", { type: "button", className: css.panelUnpin, "aria-label": unpinLabel, onClick: (event) => {
                        // Unpin is rendered only while this navigation also renders More.
                        const navigation = event.currentTarget.closest('nav');
                        const more = navigation.querySelector('button[aria-haspopup="menu"]');
                        focusWithoutRing(more);
                        setPinned(id, false);
                    }, children: _jsx(IconPinFillRegular, { size: 14 }) }) })] }));
}
/** The panel list's More launcher: a panel-row button whose menu rows come from `sidebar.panellist.actions`. */
function PanelMoreMenu({ wide, label, entries, onOpen, onPinnedChange, trackEntryClick, renderSlot }) {
    const [open, setOpen] = useState(false);
    const onDismiss = useCallback(() => { setOpen(false); }, []);
    return (_jsx(Menu, { open: open, onClose: onDismiss, portal: true, autoFocus: true, className: css.moreAnchor, listClassName: css.moreMenu, anchor: (_jsx(Tooltip, { label: label, delayMs: 500, disabled: wide, children: _jsxs("button", { type: "button", className: css.panelRow, "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open, onClick: () => {
                    trackEntryClick({ menu_name: 'more', position: 'sidebar' });
                    setOpen(value => !value);
                }, children: [_jsx("span", { className: css.panelGlyph, "aria-hidden": "true", children: _jsx(IconAppsAddOutlineRegular, { size: wide ? 16 : 18 }) }), wide && _jsx("span", { className: clsx(css.panelTitle, css.wide), children: label })] }) })), children: renderSlot('sidebar.panellist.actions', { entries, onOpen, onPinnedChange, onDismiss }) }));
}
/**
 * Render the sidebar column shell.
 * @param props - composed slot props (runtime share + injected callbacks, contract/slots.ts).
 * @returns the sidebar element tree.
 */
export function SidebarRoot({ collapsed, width, drawer, animating, startSession, toggleSidebar, selectPanel, setPinned, trackEntryClick, useRemoteAccess, usePanels, useEntryPins, useEntryActions, useShortcuts, usePanelInfo, t, renderSlot, renderFactorySlot, }) {
    const panels = usePanels(snapshot => snapshot);
    const unpinned = useEntryPins(ids => ids);
    const activePanelId = usePanelInfo(info => info.activePanelId);
    const hasEntryActions = useEntryActions(registered => registered);
    const shortcut = useShortcuts(rows => rows.find(row => row.id === 'sidebar.left.toggle'));
    const newShortcut = useShortcuts(rows => rows.find(row => row.id === 'session.new'));
    // A page whose access snapshot excludes starting a Session offers no New Session affordance.
    const canStartSession = useRemoteAccess('session/create');
    const toggleLabel = collapsed ? t('toggle.open') : t('toggle.collapse');
    // Wide content stays mounted while the collapse animates (fading via
    // .collapsed .wide), unmounts at settle, and remounts right away on expand.
    // A closed drawer retains its content with the rail phase already settled.
    const [settled, setSettled] = useState(collapsed);
    useEffect(() => {
        if (drawer || !collapsed) {
            setSettled(collapsed);
            return;
        }
        const timer = window.setTimeout(() => { setSettled(true); }, COLLAPSE_SETTLE_MS);
        return () => { window.clearTimeout(timer); };
    }, [collapsed, drawer]);
    const windowsTitlebar = document.documentElement.hasAttribute('data-windows-titlebar');
    const wide = drawer || (windowsTitlebar ? !collapsed : !collapsed || !settled);
    const [scrollHandoff] = useState(createScrollHandoff);
    const sectionHookContext = useMemo(() => ({ useSectionScroller: scrollHandoff.useSectionScroller }), [scrollHandoff]);
    // The Windows titlebar hosts the New Session controls while the sidebar is collapsed.
    const openNewSession = () => {
        trackEntryClick({ menu_name: 'new_session', position: windowsTitlebar && collapsed ? 'titlebar' : 'sidebar' });
        startSession();
    };
    // The Windows caption menus occupy the strip to the right of these controls
    // (that is what --dsh-windows-menu-start reserves), so a right-side bubble
    // lands under their text. Below the caption is the only clear side.
    const captionTooltipSide = windowsTitlebar ? 'bottom' : 'right';
    // Freeze the content at its expanded width while it fades out (collapsed
    // && wide): the sliding column then clips it instead of reflowing it. The
    // rail layout (.collapsed styles) only applies once the fade settles.
    const lastWideWidth = useRef(width);
    if (drawer || !collapsed)
        lastWideWidth.current = width;
    // A closed drawer returns to the static rail; only a live collapse fades it in.
    const animateRail = useRef(!collapsed);
    if (drawer || !collapsed)
        animateRail.current = !collapsed;
    // Scrollbars in the column follow the pointer: .quietBars rebinds them away
    // whenever the pointer is outside, and its stylesheet owns the delay and
    // fade, so a pointer that returns before the fade starts sees no change.
    const column = useRef(null);
    const sidebarFocus = useRef(null);
    useModalLayer(column, drawer && !collapsed, toggleSidebar);
    useLayoutEffect(() => {
        if (!collapsed)
            return;
        const controlled = sidebarFocus.current?.getAttribute('aria-controls')?.split(/\s+/) ?? [];
        const ownsMenuFocus = controlled.some(id => document.getElementById(id)?.contains(document.activeElement));
        if (sidebarFocus.current !== document.activeElement && !ownsMenuFocus)
            return;
        const opener = drawer
            ? column.current?.ownerDocument.querySelector('[data-sidebar-opener]')
            : column.current?.querySelector('[data-sidebar-toggle]');
        if (opener != null && !isBehindModal(opener))
            focusWithoutRing(opener, { preventScroll: true });
    }, [drawer, collapsed]);
    const [pointerInside, setPointerInside] = useState(false);
    // Inside is decided by the column's BOX, not by DOM containment, for every
    // pointer move that reaches the column. ui-settings renders its
    // full-viewport panel as a fixed-position DESCENDANT of this column, and the
    // column's menus and tooltips are React portals, so a pointer over them
    // fires no `pointerleave` here while their moves still bubble to it. The
    // element's own leave stays as the one signal geometry cannot give: a
    // pointer that leaves the window emits no further moves.
    const trackPointer = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setPointerInside(event.clientX >= rect.left && event.clientX < rect.right
            && event.clientY >= rect.top && event.clientY < rect.bottom);
    };
    const buildVersion = localBuildVersion();
    // The local-build fallbacks copy the badge text; the brand button below
    // skips New Session for clicks inside them. The click still bubbles, so
    // document-level outside-click listeners see it.
    // Each successful copy bumps the key so a repeated copy replays the toast.
    const [copiedToast, setCopiedToast] = useState(null);
    const clearCopiedToast = useCallback(() => { setCopiedToast(null); }, []);
    const openPanel = useCallback((id) => {
        const entry = officialEntry(id);
        if (entry !== undefined)
            trackEntryClick({ menu_name: entry, position: 'sidebar_more' });
        const panel = panels.find(candidate => candidate.id === id);
        if (panel !== undefined)
            selectPanel(panel.id);
    }, [panels, selectPanel, trackEntryClick]);
    const copyVersion = (version) => () => {
        void writeClipboard(version).then((ok) => {
            if (ok)
                setCopiedToast(seq => (seq ?? 0) + 1);
        });
    };
    const darwinDesktop = isDarwinDesktop();
    // DSH_IDE_SHELL_CHROME: ViewPane / conversation header owns collapse; skip Host rail toggle.
    const ideShell = globalThis.__DSH_IDE_CANVAS__ != null;
    // Rail resting state is the whale mark; hovering swaps in the panel icon
    // (the expand affordance, figma sidebar-hover flow). Expanded it is a plain
    // panel icon.
    const toggle = ideShell ? null : (_jsx(Tooltip, { label: toggleLabel, shortcutKeys: shortcut?.keys, delayMs: 500, side: captionTooltipSide, portal: drawer, children: _jsxs("button", { "data-sidebar-toggle": true, "data-modal-autofocus": drawer || undefined, type: "button", className: clsx(css.iconButton, css.toggle), "aria-label": toggleLabel, "aria-keyshortcuts": shortcut?.aria, onClick: () => { toggleSidebar(); }, children: [!wide && !windowsTitlebar && (_jsx("span", { className: css.railMark, "aria-hidden": "true", children: renderSlot('sidebar.brand.mark', { size: 24 }, { fallback: _jsx(FishLogo, { size: 24 }) }) })), _jsx(IconPanelLeftOutlineRegular, { className: css.panelIcon, size: wide || windowsTitlebar ? 16 : 18 }), !wide && renderSlot('sidebar.toggle.badge', {})] }) }));
    return (_jsxs("div", { ref: column, onFocusCapture: (event) => { sidebarFocus.current = event.target; }, role: drawer ? 'dialog' : undefined, "data-shortcut-modal": drawer ? 'sidebar' : undefined, "aria-modal": drawer && !collapsed ? true : undefined, "aria-label": drawer ? t('navigation.label') : undefined, tabIndex: drawer ? -1 : undefined, className: clsx(css.root, !wide && css.collapsed, !wide && animateRail.current && css.railIn, !drawer && collapsed && wide && css.fading, !pointerInside && css.quietBars), style: wide ? { width: !drawer && collapsed ? lastWideWidth.current : width } : undefined, "data-sidebar-animating": animating || undefined, onPointerEnter: trackPointer, onPointerMove: trackPointer, onPointerLeave: () => { setPointerInside(false); }, children: [darwinDesktop && toggle !== null && _jsx("div", { className: css.topStrip, "data-window-drag": true, children: toggle }), _jsxs("div", { className: css.logoRow, "data-window-drag": true, children: [wide && (() => {
                        const identity = (_jsxs("span", { className: css.brandIdentity, "aria-hidden": "true", children: [_jsx("span", { className: css.brandMark, children: renderSlot('sidebar.brand.mark', { size: 24 }, {
                                        fallback: buildVersion === undefined
                                            ? _jsx(FishLogo, { size: 24 })
                                            : _jsx("span", { className: css.copyVersion, "data-copy-version": true, onClick: copyVersion(buildVersion), children: _jsx(FishLogo, { size: 24 }) }),
                                    }) }), _jsx("span", { className: css.brandName, children: renderSlot('sidebar.brand.name', {}, {
                                        fallback: buildVersion === undefined
                                            ? _jsx("span", { className: css.fallbackBrandName, children: t('brand.localBuild') })
                                            : (_jsxs("span", { className: clsx(css.localBuildBrand, css.copyVersion), "data-copy-version": true, onClick: copyVersion(buildVersion), children: [_jsx("span", { className: css.localBuildTitle, children: t('brand.localBuild') }), _jsx("span", { className: css.buildVersion, children: buildVersion })] })),
                                    }) })] }));
                        return darwinDesktop || !canStartSession
                            ? _jsx("span", { className: clsx(css.brand, css.wide), children: identity })
                            : (_jsx("button", { type: "button", className: clsx(css.brand, css.wide), "aria-label": t('session.new.label'), "aria-keyshortcuts": newShortcut?.aria, onClick: (event) => {
                                    if (event.target.closest('[data-copy-version]') !== null)
                                        return;
                                    openNewSession();
                                }, children: identity }));
                    })(), !darwinDesktop && toggle] }), canStartSession && (_jsx("div", { className: css.newSessionRow, children: renderSlot('sidebar.session.action', { wide }, {
                    children: (_jsx(Tooltip, { label: t('session.new.label'), shortcutKeys: newShortcut?.keys, delayMs: 500, side: captionTooltipSide, disabled: wide, children: _jsxs("button", { type: "button", className: css.newSession, "aria-label": t('session.new.label'), "aria-keyshortcuts": newShortcut?.aria, onClick: openNewSession, children: [_jsx("span", { className: css.newSessionLabelMask, children: _jsxs("span", { className: css.newSessionContent, children: [wide
                                                ? _jsx(IconNewChatOutlineMedium, { size: 14 })
                                                : _jsx(IconNewChatOutlineRegular, { size: windowsTitlebar ? 16 : 18 }), wide && _jsx("span", { className: clsx(css.newSessionLabel, css.wide), children: t('session.new') })] }) }), wide && newShortcut !== undefined && newShortcut.keys.length > 0 && _jsx("span", { className: css.newSessionShortcut, "aria-hidden": "true", children: _jsx(ShortcutKeys, { keys: newShortcut.keys }) })] }) })),
                }) })), _jsxs("div", { className: css.scrollRegion, children: [_jsxs("div", { ref: scrollHandoff.bindViewportRef, className: css.scrollArea, "data-sidebar-scrollport": wide ? '' : undefined, children: [panels.length > 0 && (_jsxs("nav", { className: css.panelList, "aria-label": t('panels.label'), children: [panels.filter(({ id }) => id === FIXED_PANEL_ID || !hasEntryActions || !unpinned.includes(id)).map(({ id, label }) => (_jsx(PanelRow, { id: id, label: label, wide: wide, unpinLabel: t('panels.unpin', { name: label }), unpinTooltip: t('panels.unpinTooltip'), canUnpin: hasEntryActions && id !== FIXED_PANEL_ID, setPinned: setPinned, usePanelInfo: usePanelInfo, selectPanel: selectPanel, trackEntryClick: trackEntryClick, renderFactorySlot: renderFactorySlot }, id))), hasEntryActions && (_jsx(PanelMoreMenu, { wide: wide, label: t('panels.more'), entries: panels.filter(({ id }) => id !== FIXED_PANEL_ID)
                                            .map(({ id, label }) => ({ id, label, pinned: !unpinned.includes(id), active: id === activePanelId })), onOpen: openPanel, onPinnedChange: setPinned, trackEntryClick: trackEntryClick, renderSlot: renderSlot }))] })), _jsx("div", { className: css.regionArea, children: renderSlot('sidebar.workspaces', {
                                    wide,
                                    expandSidebar: () => { if (collapsed)
                                        toggleSidebar(); },
                                }, { hookContext: sectionHookContext }) })] }), _jsx("span", { className: css.scrollFade, "aria-hidden": "true" })] }), copiedToast !== null && (_jsx(Toast, { tone: "success", text: t('version.copied'), onDone: clearCopiedToast }, copiedToast)), _jsxs("div", { className: css.footArea, children: [_jsx("div", { className: css.footerActions, children: renderSlot('sidebar.footer.action', { wide }) }), _jsx("div", { className: css.settingsArea, children: renderSlot('sidebar.settings', { wide }) })] })] }));
}
//# sourceMappingURL=SidebarRoot.js.map