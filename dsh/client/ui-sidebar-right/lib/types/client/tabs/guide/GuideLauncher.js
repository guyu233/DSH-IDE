import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Shared Start doorway: compass + pinned entry capsules + optional More tools.
 * Callers supply `onOpen(kind)` — this tree never mounts tool tab bodies.
 */
import { useCallback, useState } from 'react';
import clsx from 'clsx';
import { Menu, ShortcutKeys, isDshIdeShell, openIdeTerminal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CompassGlyph, CubeGlyph } from "./GuideTitle.js";
import { GuideMoreIcon } from "./GuideMoreIcon.js";
import { FIXED_GUIDE_KIND, guideEntryId } from "./guide-pins.js";
import css from './GuideBody.module.css';
/** Entry count past which descriptions drop to stay light. */
export const MAX_DESCRIBED_GUIDE_ENTRIES = 4;
/** One entry capsule. */
function EntryBox({ entry, described, preview, onPick, shortcut }) {
    const Icon = entry.icon ?? CubeGlyph;
    const description = described && !preview ? entry.description?.() : undefined;
    const iconSize = preview ? 16 : description === undefined ? 22 : 26;
    return (_jsxs("button", { type: "button", className: clsx(css.entry, preview && css.entryPreview), "data-sidebar-right-guide-entry": entry.kind, "aria-keyshortcuts": shortcut?.aria, onClick: () => { onPick(entry); }, children: [_jsx("span", { className: css.entryIcon, children: _jsx(Icon, { size: iconSize, className: entry.icon === undefined ? css.placeholderInk : undefined }) }), _jsxs("span", { className: css.entryText, children: [_jsx("span", { className: css.entryTitle, children: entry.title() }), description !== undefined && _jsx("span", { className: css.entryDescription, children: description })] }), !preview && shortcut !== undefined && shortcut.keys.length > 0 && _jsx(ShortcutKeys, { keys: shortcut.keys })] }));
}
/** More card; rows come from `sidebar.right.tab.guide.actions` when `renderSlot` is provided. */
function GuideMoreMenu({ label, entries, onOpen, onPinnedChange, renderSlot, onMore, preview }) {
    const [open, setOpen] = useState(false);
    const onDismiss = useCallback(() => { setOpen(false); }, []);
    // Header doorway has no guide.actions renderSlot (owned by the guide tab). Fall
    // back to onMore so the capsule still shows and can open the full Start page.
    if (renderSlot === undefined) {
        if (onMore === undefined)
            return null;
        return (_jsxs("button", { type: "button", className: clsx(css.entry, preview && css.entryPreview), "aria-label": label, onClick: onMore, children: [_jsx("span", { className: css.entryIcon, children: _jsx(GuideMoreIcon, {}) }), _jsx("span", { className: css.entryText, children: _jsx("span", { className: css.entryTitle, children: label }) })] }));
    }
    return (_jsx(Menu, { open: open, onClose: onDismiss, portal: true, autoFocus: true, minWidthFromAnchor: true, align: "end", className: clsx(css.moreAnchor, preview && css.moreAnchorPreview), listClassName: css.moreMenu, anchor: (_jsxs("button", { type: "button", className: clsx(css.entry, preview && css.entryPreview), "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(value => !value); }, children: [_jsx("span", { className: css.entryIcon, children: _jsx(GuideMoreIcon, {}) }), _jsx("span", { className: css.entryText, children: _jsx("span", { className: css.entryTitle, children: label }) })] })), children: renderSlot('sidebar.right.tab.guide.actions', { entries, onOpen, onPinnedChange, onDismiss }) }));
}
/** Compass frame around the doorway capsules. */
export function ShippedGuide({ children, compact, preview }) {
    return (_jsxs("div", { className: clsx(compact ? css.launcher : css.guide, preview && css.preview), "data-sidebar-right-guide": compact ? 'launcher' : '', children: [_jsx("span", { className: css.hero, "aria-hidden": "true", children: _jsx(CompassGlyph, { size: preview ? 32 : compact ? 40 : 56 }) }), children] }));
}
/**
 * Start doorway UI. Picking an entry only invokes `onOpen` — no tool body mounts here.
 */
export function GuideLauncher({ entries, unpinned, shortcuts, hasEntryActions, moreLabel, onOpen, setPinned, compact, preview, onMore, renderSlot, useTabInfo, }) {
    const ide = isDshIdeShell();
    const openKind = useCallback((kind) => {
        if (!ide) {
            onOpen(kind);
            return;
        }
        if (kind === 'files') {
            void globalThis.__DSH_IDE__?.request?.('workbench.view.explorer');
            return;
        }
        if (kind === 'terminal') {
            void openIdeTerminal();
            return;
        }
        if (kind === 'browser') {
            void globalThis.__DSH_IDE__?.request?.('workbench.action.browser.open');
            return;
        }
        onOpen(kind);
    }, [ide, onOpen]);
    const pickEntry = useCallback((selected) => { openKind(selected.kind); }, [openKind]);
    const openEntry = useCallback((id) => {
        const entry = entries.find(candidate => guideEntryId(candidate) === id);
        if (entry !== undefined)
            openKind(entry.kind);
    }, [entries, openKind]);
    const visibleEntries = entries.filter(entry => entry.kind === FIXED_GUIDE_KIND || !unpinned.includes(guideEntryId(entry)));
    // IDE Start page + header card: preview rows (no long descriptions / shortcuts).
    const usePreview = preview === true || (preview !== false && isDshIdeShell());
    const described = !usePreview && visibleEntries.length <= MAX_DESCRIBED_GUIDE_ENTRIES;
    // Guide tab: More only while actions are registered. Header doorway: always
    // show the capsule when onMore is provided (actions slot lives on the guide tab).
    const showMore = renderSlot !== undefined
        ? hasEntryActions
        : onMore !== undefined;
    return (_jsxs(ShippedGuide, { preview: usePreview, ...(compact === true ? { compact: true } : {}), children: [visibleEntries.map((entry) => {
                const description = described ? entry.description?.() : undefined;
                const fallback = (_jsx(EntryBox, { entry: entry, described: described, preview: usePreview, shortcut: shortcuts.find(shortcut => shortcut.id === entry.commandId), onPick: pickEntry }));
                if (renderSlot === undefined || useTabInfo === undefined) {
                    return (_jsx("div", { className: clsx(css.entryCell, usePreview && css.entryCellPreview), children: fallback }, JSON.stringify([entry.providerId, entry.id])));
                }
                return (_jsx("div", { className: clsx(css.entryCell, usePreview && css.entryCellPreview), children: renderSlot('sidebar.right.tab.guide.entry', {
                        entryId: entry.id, kind: entry.kind, title: entry.title(),
                        ...description === undefined ? {} : { description },
                    }, {
                        entryKey: entry.providerId, hookContext: useTabInfo,
                        fallback,
                    }) }, JSON.stringify([entry.providerId, entry.id])));
            }), showMore && (_jsx(GuideMoreMenu, { label: moreLabel, preview: usePreview, entries: entries.filter(entry => entry.kind !== FIXED_GUIDE_KIND)
                    .map(entry => ({ id: guideEntryId(entry), label: entry.title(), pinned: !unpinned.includes(guideEntryId(entry)) })), onOpen: openEntry, onPinnedChange: setPinned, ...(renderSlot !== undefined ? { renderSlot } : {}), ...(onMore !== undefined ? { onMore } : {}) }))] }));
}
//# sourceMappingURL=GuideLauncher.js.map