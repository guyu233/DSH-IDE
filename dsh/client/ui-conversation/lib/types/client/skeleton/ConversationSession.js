import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Strict per-session header/body content inserted into the resident conversation layout. */
import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from 'react';
import clsx from 'clsx';
import { Button, IconEllipsisOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { resolveActiveView } from "../view-selection.js";
import { FIXED_VIEW_ID } from "../view-pins.js";
import { DefaultConversationViews } from "./DefaultConversationViews.js";
import css from './ConversationRoot.module.css';
/** The View tab row's More launcher; its menu rows come from `conversation.session.header.views.actions`. */
function ViewsMoreMenu({ label, current, entries, onOpen, onPinnedChange, renderSlot }) {
    const [open, setOpen] = useState(false);
    const onDismiss = useCallback(() => { setOpen(false); }, []);
    const toggleMenu = useCallback(() => { setOpen(value => !value); }, []);
    return (_jsx(Menu, { open: open, onClose: onDismiss, portal: true, autoFocus: true, className: css.viewsMoreAnchor, listClassName: css.viewsMoreMenu, anchor: (_jsx(Tooltip, { label: label, portal: true, children: _jsx(Button, { size: "sm", className: clsx(css.viewsMore, current && css.viewsMoreActive), "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open, onClick: toggleMenu, children: _jsx(IconEllipsisOutlineRegular, { size: 13 }) }) })), children: renderSlot('conversation.session.header.views.actions', { entries, onOpen, onPinnedChange, onDismiss }) }));
}
/** Approximate 13px text advance: full-width glyphs take one em, other glyphs about half. */
const WIDE_GLYPH = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/u;
const WIDE_GLYPH_WIDTH = 13;
const NARROW_GLYPH_WIDTH = 7;
/** Mirrors the `.tabLabel` max-width in `ConversationRoot.module.css`. */
const TAB_LABEL_MAX_WIDTH = 88;
/** Estimate whether a View tab label exceeds its 88px cell. */
function labelNeedsTooltip(label) {
    let width = 0;
    for (const glyph of label)
        width += WIDE_GLYPH.test(glyph) ? WIDE_GLYPH_WIDTH : NARROW_GLYPH_WIDTH;
    return width > TAB_LABEL_MAX_WIDTH;
}
/** One View tab label; its full-name tooltip is offered only when the text is expected to overflow. */
function ViewTabLabel({ label }) {
    return (_jsx(Tooltip, { label: label, portal: true, disabled: !labelNeedsTooltip(label), children: _jsx("span", { className: css.tabLabel, children: label }) }));
}
function deriveAncestry(list, id) {
    const chain = [];
    const seen = new Set();
    let cursor = id;
    while (cursor !== undefined) {
        if (seen.has(cursor))
            break;
        seen.add(cursor);
        const summary = list.byId[cursor];
        if (summary === undefined)
            break;
        chain.unshift({
            id: summary.id,
            displayTitle: summary.displayTitle,
            subagent: summary.origin === 'subagent',
        });
        // Subagents and side conversations are not listed in the sidebar; their crumbs lead back to a listed ancestor.
        if (summary.origin !== 'subagent' && summary.origin !== 'side')
            break;
        cursor = summary.parentId;
    }
    return chain;
}
function equalBreadcrumbs(left, right) {
    return left.length === right.length
        && left.every((item, index) => {
            const other = right.at(index);
            return other !== undefined && item.id === other.id && item.displayTitle === other.displayTitle;
        });
}
/**
 * Renders Session header chrome above the resident conversation scrollport.
 * @param props - Strict Session store, view ledger, navigation, render, and locale shares.
 * @returns Session navigation controls, with title and tabs after conversation starts.
 */
export function ConversationSessionHeader({ sessionId, hideChrome, useSessions, useConversationViews, useStore, renderSlot, renderFactorySlot, open, useContextMenu, selectView, setPinned, t, useEntryPins, useEntryActions, }) {
    const { getTriggerProps } = useContextMenu();
    const tabs = useConversationViews(value => value);
    const selectedId = useStore(s => s.view);
    const active = resolveActiveView(tabs, selectedId);
    const ancestry = useSessions(s => deriveAncestry(s, sessionId), equalBreadcrumbs);
    const unpinned = useEntryPins(ids => ids);
    const hasEntryActions = useEntryActions(registered => registered);
    const showTabs = !hideChrome && tabs.length > 1;
    const tabRow = useRef(null);
    // Until the first delivery every preferred View stays outside, which is already final when they fit.
    // A narrow row may show them for one frame before the delivery folds the rest into More.
    const [visibleViewLimit, setVisibleViewLimit] = useState(Number.POSITIVE_INFINITY);
    // Observe only the available row width. Nothing here reads layout synchronously: during a Session
    // switch, that read would force layout of the whole newly mounted page inside this commit.
    useEffect(() => {
        const row = tabRow.current;
        if (row === null || !hasEntryActions || typeof ResizeObserver === 'undefined')
            return;
        // The row has padding but no border or scrollbar, so its rounded border-box width equals clientWidth.
        // A transition keeps React 19 from rendering the fold inside this delivery together with synchronous updates
        // from other observers, where the resized row would leave a ResizeObserver notification undelivered.
        const observer = new ResizeObserver((entries) => {
            startTransition(() => {
                for (const entry of entries) {
                    for (const size of entry.borderBoxSize)
                        setVisibleViewLimit(Math.max(1, Math.floor((Math.round(size.inlineSize) - 48) / 120)));
                }
            });
        });
        observer.observe(row, { box: 'border-box' });
        return () => { observer.disconnect(); };
    }, [showTabs, hasEntryActions]);
    const { visibleTabs, moreTabs } = useMemo(() => {
        const preferred = [
            ...tabs.filter(tab => tab.id === FIXED_VIEW_ID),
            ...tabs.filter(tab => tab.id !== FIXED_VIEW_ID && !unpinned.includes(tab.id)),
        ];
        const visibleTabs = hasEntryActions ? preferred.slice(0, visibleViewLimit) : preferred;
        const visibleIds = new Set(visibleTabs.map(tab => tab.id));
        return { visibleTabs, moreTabs: tabs.filter(tab => !visibleIds.has(tab.id)) };
    }, [tabs, unpinned, hasEntryActions, visibleViewLimit]);
    const currentInMore = moreTabs.some(tab => tab.id === active?.id);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.titleRow, children: [!hideChrome && (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.titleCluster, children: [_jsxs("nav", { className: css.crumbs, "aria-label": t('session.hierarchy'), children: [ancestry.map((summary, index) => {
                                                const last = index === ancestry.length - 1;
                                                // The current crumb has no navigation, so it is plain text
                                                // rather than a disabled button: on darwin desktop a button
                                                // would subtract itself from the header's drag row (ui-web
                                                // base.css) and leave the title inert for dragging too.
                                                const title = last
                                                    ? (_jsx("span", { className: clsx(css.crumb, css.crumbCurrent), children: summary.displayTitle }))
                                                    : (_jsx("button", { type: "button", className: css.crumb, onClick: () => { open(summary.id); }, children: summary.displayTitle }));
                                                const lineage = last || summary.subagent;
                                                const lineageOwner = {
                                                    lineageSessionId: summary.id,
                                                    displayTitle: summary.displayTitle,
                                                    ...last ? {} : { openTitle: () => { open(summary.id); } },
                                                };
                                                return (_jsxs("span", { className: css.crumbSeg, ...getTriggerProps({ kind: 'session', value: { sessionId: summary.id, displayTitle: summary.displayTitle } }), children: [index > 0 && _jsx("span", { className: css.crumbSep, children: "/" }), lineage
                                                            ? summary.subagent
                                                                ? renderSlot('conversation.session.header.lineage', lineageOwner, { fallback: title })
                                                                : (_jsxs(_Fragment, { children: [title, renderSlot('conversation.session.header.lineage', lineageOwner, { fallback: null })] }))
                                                            : title] }, summary.id));
                                            }), ancestry.length === 0 && _jsx("span", { className: css.crumbCurrent, children: sessionId })] }), _jsx("div", { className: css.headerActions, children: renderSlot('conversation.session.header.actions', {}) })] }), _jsxs("div", { className: css.headerUtilities, children: [renderSlot('conversation.session.header.utilities', {}), renderFactorySlot('contextMenu.button', {
                                        target: { kind: 'sessionHeader', value: { sessionId } },
                                        label: t('header.more'), size: 'sm',
                                    })] })] })), _jsx("div", { className: css.headerCorner, "data-conversation-header-corner": "", children: renderSlot('conversation.session.header.corner', {}) })] }), showTabs && (_jsxs("div", { ref: tabRow, className: css.tabs, children: [_jsx("div", { className: css.viewTabs, role: "tablist", "data-conversation-tabs": "", children: visibleTabs.map(viewTab => (_jsx("button", { type: "button", role: "tab", "aria-selected": viewTab.id === active?.id, className: clsx(css.tab, viewTab.id === active?.id && css.tabActive), onClick: () => { selectView(viewTab.id); }, children: _jsx(ViewTabLabel, { label: viewTab.label }) }, viewTab.id))) }), hasEntryActions && (_jsx(ViewsMoreMenu, { label: t('session.moreViews'), current: currentInMore, entries: moreTabs.map(viewTab => ({
                            id: viewTab.id, label: viewTab.label,
                            pinned: !unpinned.includes(viewTab.id), active: viewTab.id === active?.id,
                        })), onOpen: selectView, onPinnedChange: setPinned, renderSlot: renderSlot }))] }))] }));
}
/**
 * Renders the active Session view inside the resident scrollport and keeps
 * the input draft mirrored while blank Hero chrome is visible.
 * @param props - Strict Session input/store, view ledger, and render shares.
 * @returns the active view area, or null while the Session remains blank.
 */
export function ConversationSession(props) {
    return _jsx(DefaultConversationViews, { ...props });
}
//# sourceMappingURL=ConversationSession.js.map