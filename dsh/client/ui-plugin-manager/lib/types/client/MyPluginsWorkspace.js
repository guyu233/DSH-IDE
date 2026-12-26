import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Local grouped navigation for installed plugins, built-in settings, and experimental extensions. */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, } from 'react';
import { IconChevronRightOutlineRegular, IconCloseFillRegular, IconPlusOutlineRegular, IconSearchOutlineRegular, PluginArtworkDefault, PluginArtworkLoop, PluginArtworkSearch, PluginArtworkSubagent, PluginArtworkTerminal, Menu, Switch, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search';
import { MINE_SIDEBAR_MAX, MINE_SIDEBAR_MIN } from './navigation-store.js';
import css from './MyPluginsWorkspace.module.css';
import pageCss from './PluginManagerPage.module.css';
/** Artwork map matching built-in plugin settings items by configuration id. */
const BUILTIN_ARTWORK = new Map([
    ['shell', PluginArtworkTerminal],
    ['agent-loop', PluginArtworkLoop],
    ['subagent', PluginArtworkSubagent],
    ['web-search', PluginArtworkSearch],
]);
function EntryArtwork({ entry }) {
    const source = entry.iconSrc;
    const [settled, setSettled] = useState();
    const failed = settled?.status === 'failed' && settled.source === source;
    const loading = Boolean(source) && !failed && !(settled?.status === 'ready' && settled.source === source);
    const observeImage = useCallback((image) => {
        if (image !== null && image.complete && source) {
            setSettled({ source, status: image.naturalWidth > 0 ? 'ready' : 'failed' });
        }
    }, [source]);
    const Fallback = (entry.iconKind === undefined ? undefined : BUILTIN_ARTWORK.get(entry.iconKind)) ?? PluginArtworkDefault;
    return (_jsx("span", { className: css.icon, "aria-hidden": "true", "data-muted": entry.enabled === false || entry.needsInstall, "data-icon-loading": loading || undefined, children: source && !failed ? (_jsxs(_Fragment, { children: [loading && _jsx("span", { className: `${css.iconSkeleton} ${pageCss.skeletonFill}`, "data-plugin-icon-skeleton": true }), _jsx("img", { ref: observeImage, src: source, alt: "", width: 22, height: 22, onLoad: () => { setSettled({ source, status: 'ready' }); }, onError: () => { setSettled({ source, status: 'failed' }); } }, source)] })) : _jsx(Fallback, { size: 22 }) }));
}
/** Section actions preserve the selected detail while their menu is open. */
function GroupAction({ action }) {
    const [open, setOpen] = useState(false);
    const close = useCallback(() => { setOpen(false); }, []);
    const activate = useCallback(() => {
        if (action.items === undefined)
            action.onClick();
        else
            setOpen(value => !value);
    }, [action]);
    const select = useCallback((id) => {
        setOpen(false);
        action.items?.find(item => item.id === id)?.onSelect();
    }, [action.items]);
    const anchor = (_jsx(Tooltip, { label: action.label, side: "bottom", delayMs: 300, portal: true, children: _jsx("button", { type: "button", className: css.headerAction, "aria-label": action.label, "data-active": (action.items === undefined ? action.active : open) || undefined, "aria-haspopup": action.items === undefined ? undefined : 'menu', "aria-expanded": action.items === undefined ? undefined : open, onClick: activate, children: _jsx(IconPlusOutlineRegular, { size: 13, "aria-hidden": "true" }) }) }));
    if (action.items === undefined)
        return anchor;
    return _jsx(Menu, { open: open, anchor: anchor, items: action.items, onSelect: select, onClose: close, portal: true, autoFocus: true, align: "end" });
}
/** Non-interactive placeholders follow the sidebar's group, icon, and row spacing. */
function NavigationSkeleton({ label, announce }) {
    return (_jsx("div", { className: css.skeleton, ...(announce ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true }), children: [4, 4].map((count, group) => (_jsxs("section", { className: css.group, "aria-hidden": "true", children: [_jsx("div", { className: `${css.groupHeader} ${css.skeletonHeading}`, children: _jsx("span", { className: pageCss.skeletonFill }) }), _jsx("div", { className: css.entries, children: Array.from({ length: count }, (_, row) => (_jsxs("div", { className: css.entry, children: [_jsx("span", { className: css.icon, children: _jsx("span", { className: `${css.iconSkeleton} ${pageCss.skeletonFill}` }) }), _jsx("span", { className: `${css.skeletonLabel} ${pageCss.skeletonFill}` })] }, row))) })] }, group))) }));
}
function collapsedEntries(group, selected) {
    const { entries, initiallyVisibleIds, initiallyVisibleCount, pinEnabled } = group;
    const selectedEntry = entries.find(entry => entry.id === selected);
    if (initiallyVisibleIds !== undefined) {
        const initial = entries.filter(entry => initiallyVisibleIds.includes(entry.id));
        const pinned = selectedEntry && !initial.includes(selectedEntry) ? [...initial, selectedEntry] : initial;
        return entries.filter(entry => pinned.includes(entry));
    }
    if (initiallyVisibleCount === undefined)
        return entries;
    if (!pinEnabled) {
        const initial = entries.slice(0, initiallyVisibleCount);
        if (!selectedEntry || initial.includes(selectedEntry))
            return initial;
        return [...initial.slice(0, Math.max(0, initiallyVisibleCount - 1)), selectedEntry];
    }
    let remainingSlots = Math.max(0, initiallyVisibleCount - entries.filter(entry => entry.enabled === true).length);
    const initial = entries.filter((entry) => {
        if (entry.enabled === true)
            return true;
        if (remainingSlots > 0) {
            remainingSlots -= 1;
            return true;
        }
        return false;
    });
    if (!selectedEntry || initial.includes(selectedEntry))
        return initial;
    const dropIndex = initial.findLastIndex(entry => entry.enabled !== true);
    const trimmed = dropIndex >= 0 ? initial.filter((_, index) => index !== dropIndex) : initial;
    return [...trimmed, selectedEntry];
}
/** Step size (px) when resizing the plugin sidebar with arrow keys. */
const SIDEBAR_KEY_STEP = 16;
/** Vertical resize handle along the sidebar's trailing edge, matching AppFrame's 8px hit strip. */
function SidebarResizeHandle({ width, label, onMeasureWidth, onResize, }) {
    const drag = useRef(null);
    const resizeRef = useRef(onResize);
    resizeRef.current = onResize;
    const stop = useCallback(() => {
        const state = drag.current;
        if (state === null)
            return;
        drag.current = null;
        if (state.frame !== null)
            cancelAnimationFrame(state.frame);
        if (state.element.hasPointerCapture(state.id))
            state.element.releasePointerCapture(state.id);
    }, []);
    useEffect(() => stop, [stop]);
    const handlePointerDown = useCallback((event) => {
        if (event.button !== 0 || drag.current !== null)
            return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
            element: event.currentTarget,
            id: event.pointerId,
            startX: event.clientX,
            startWidth: onMeasureWidth(),
            latestX: event.clientX,
            frame: null,
        };
    }, [onMeasureWidth]);
    const handlePointerMove = useCallback((event) => {
        const state = drag.current;
        if (state === null || state.id !== event.pointerId)
            return;
        state.latestX = event.clientX;
        if (state.frame !== null)
            return;
        state.frame = requestAnimationFrame(() => {
            state.frame = null;
            resizeRef.current(state.startWidth + (state.latestX - state.startX));
        });
    }, []);
    const handlePointerUp = useCallback((event) => {
        const state = drag.current;
        if (state === null || state.id !== event.pointerId)
            return;
        if (event.clientX !== state.startX)
            resizeRef.current(state.startWidth + (event.clientX - state.startX));
        stop();
    }, [stop]);
    const handlePointerCancel = useCallback((event) => {
        if (drag.current?.id === event.pointerId)
            stop();
    }, [stop]);
    const handleKeyDown = useCallback((event) => {
        const targets = {
            ArrowLeft: width - SIDEBAR_KEY_STEP,
            ArrowRight: width + SIDEBAR_KEY_STEP,
            Home: MINE_SIDEBAR_MIN,
            End: MINE_SIDEBAR_MAX,
        };
        const next = targets[event.key];
        if (next === undefined)
            return;
        event.preventDefault();
        resizeRef.current(next);
    }, [width]);
    return (_jsx("div", { className: css.resizeHandle, role: "separator", tabIndex: 0, "aria-orientation": "vertical", "aria-label": label, "aria-valuemin": MINE_SIDEBAR_MIN, "aria-valuemax": MINE_SIDEBAR_MAX, "aria-valuenow": width, onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerCancel: handlePointerCancel, onLostPointerCapture: handlePointerCancel, onKeyDown: handleKeyDown }));
}
/**
 * Render grouped sidebar navigation with pinned, real-time label/package-name search and in-place group folding.
 * Retains the search query and expansion state across compact detail transitions.
 * @param props - layout mode, visibility, groups, active selection, selection handler, and translator.
 * @returns the sidebar navigation rail.
 */
export function MyPluginsWorkspace({ compact, hidden, loading, announceLoading = true, notices, groups, selected, onSelect, t, expandedGroups: controlledExpandedGroups, onToggleGroup, initialScrollTop = 0, onScrollTopChange, sidebarWidth = null, onResizeSidebar, }) {
    const [localExpandedGroups, setLocalExpandedGroups] = useState(() => new Set());
    const expandedGroups = controlledExpandedGroups ?? localExpandedGroups;
    const [query, setQuery] = useState('');
    const shellRef = useRef(null);
    const navigationRef = useRef(null);
    const currentWidth = sidebarWidth ?? MINE_SIDEBAR_MIN;
    const measureWidth = useCallback(() => {
        const measured = shellRef.current.getBoundingClientRect().width;
        return measured > 0 ? measured : currentWidth;
    }, [currentWidth]);
    const scrollTopRef = useRef(initialScrollTop);
    const scrollRestored = useRef(false);
    const onScrollTopChangeRef = useRef(onScrollTopChange);
    onScrollTopChangeRef.current = onScrollTopChange;
    useLayoutEffect(() => {
        if (loading || scrollRestored.current)
            return;
        scrollRestored.current = true;
        if (initialScrollTop > 0)
            navigationRef.current.scrollTop = initialScrollTop;
    }, [loading, initialScrollTop]);
    useLayoutEffect(() => () => { onScrollTopChangeRef.current?.(scrollTopRef.current); }, []);
    const groupIndexes = useMemo(() => groups.map(group => ({
        group,
        index: new TextSearchIndex(group.entries, entry => ({
            fuzzy: [entry.label, entry.packageName, ...(entry.searchTitles ?? [])],
        })),
    })), [groups]);
    const trimmedQuery = query.trim();
    const searching = trimmedQuery.length > 0;
    const visibleGroups = groupIndexes
        .map(({ group, index }) => ({
        ...group,
        entries: searching ? index.search(trimmedQuery) : group.entries,
    }))
        .filter(group => group.entries.length > 0 || (!searching && group.keepWhenEmpty === true));
    const navigationId = useId();
    const [barsVisible, setBarsVisible] = useState(false);
    const lingerTimer = useRef(undefined);
    useEffect(() => () => { clearTimeout(lingerTimer.current); }, []);
    return (_jsxs("div", { ref: shellRef, className: css.navigationShell, hidden: hidden, "data-mobile": compact || undefined, onPointerEnter: (event) => {
            if (event.pointerType === 'touch')
                return;
            clearTimeout(lingerTimer.current);
            setBarsVisible(true);
        }, onPointerLeave: (event) => {
            if (event.pointerType === 'touch')
                return;
            clearTimeout(lingerTimer.current);
            lingerTimer.current = setTimeout(() => { setBarsVisible(false); }, 2000);
        }, children: [_jsxs("nav", { className: css.navigation, hidden: hidden, "data-mobile": compact || undefined, "aria-label": t('mineNavigation'), "aria-busy": loading, children: [_jsx("div", { className: css.searchHeader, children: _jsxs("div", { className: css.searchField, children: [_jsx("span", { className: css.searchLeading, "aria-hidden": "true", children: _jsx(IconSearchOutlineRegular, { size: 11 }) }), _jsx("input", { className: css.searchInput, type: "text", role: "searchbox", value: query, disabled: loading, placeholder: t('mineSearchNames'), "aria-label": t('mineSearchNames'), onChange: (event) => { setQuery(event.target.value); }, onKeyDown: (event) => { if (event.key === 'Escape') {
                                        event.preventDefault();
                                        setQuery('');
                                    } } }), query.length > 0 ? (_jsx("button", { type: "button", className: css.searchClear, disabled: loading, "aria-label": t('mineSearchClear'), onMouseDown: (event) => { event.preventDefault(); }, onClick: () => { setQuery(''); }, children: _jsx(IconCloseFillRegular, { size: 12, "aria-hidden": "true" }) })) : null] }) }), _jsxs("div", { ref: navigationRef, className: css.scrollList, "data-plugin-scroll-list": true, "data-quiet-bars": !barsVisible || undefined, onScroll: (event) => { scrollTopRef.current = event.currentTarget.scrollTop; }, children: [loading ? _jsx(NavigationSkeleton, { label: t('loading'), announce: announceLoading }) : null, !loading && searching && visibleGroups.length === 0 ? _jsx("p", { className: css.searchEmpty, role: "status", children: t('mineSearchEmpty') }) : null, !loading && visibleGroups.map((group) => {
                                const expanded = searching || expandedGroups.has(group.id);
                                const primary = collapsedEntries(group, selected);
                                const remaining = searching ? 0 : group.entries.length - primary.length;
                                const entries = expanded ? group.entries : primary;
                                const listId = `${navigationId}-${group.id}`;
                                return (_jsxs("section", { className: css.group, "data-mine-group": group.id, children: [_jsxs("div", { className: css.groupHeader, children: [_jsx("h2", { className: css.heading, children: group.label }), group.headerAction ? _jsx(GroupAction, { action: group.headerAction }) : null] }), _jsx("div", { className: css.entries, id: listId, children: entries.map(entry => (_jsxs("div", { className: css.entryRow, "data-enabled": entry.enabled, "data-selected": selected === entry.id || undefined, "data-plugin-highlight": entry.highlighted || undefined, ...entry.packageName === undefined ? {} : { 'data-plugin-package': entry.packageName }, ...entry.status === undefined ? {} : { 'data-plugin-status': entry.status }, ...entry.itemId === undefined ? {} : { 'data-plugin-item': entry.itemId }, children: [_jsxs("button", { type: "button", className: css.entry, "aria-label": entry.label, "aria-current": selected === entry.id ? 'page' : undefined, onClick: () => { onSelect(entry.id); }, children: [_jsx(EntryArtwork, { entry: entry }), _jsx("span", { className: css.entryTitle, children: _jsx("span", { className: css.label, children: entry.label }) }), entry.hasUpdate ? _jsx("span", { className: css.updateDot, role: "img", "aria-label": t('statusUpdateAvailable') }) : null, compact ? _jsx(IconChevronRightOutlineRegular, { size: 16, "aria-hidden": "true" }) : null] }), entry.customToggle && _jsx(Switch, { ...entry.customToggle })] }, entry.id))) }), remaining > 0 && (_jsx("button", { type: "button", className: css.expand, "aria-expanded": expanded, "aria-controls": listId, onClick: () => {
                                                if (onToggleGroup !== undefined) {
                                                    onToggleGroup(group.id);
                                                    return;
                                                }
                                                setLocalExpandedGroups((value) => {
                                                    const next = new Set(value);
                                                    if (next.has(group.id))
                                                        next.delete(group.id);
                                                    else
                                                        next.add(group.id);
                                                    return next;
                                                });
                                            }, children: t(expanded ? 'mineCollapse' : 'mineExpandMore', { count: String(remaining) }) }))] }, group.id));
                            }), notices] })] }), !compact && onResizeSidebar !== undefined && (_jsx(SidebarResizeHandle, { width: currentWidth, label: t('mineResizeSidebar'), onMeasureWidth: measureWidth, onResize: onResizeSidebar }))] }));
}
//# sourceMappingURL=MyPluginsWorkspace.js.map