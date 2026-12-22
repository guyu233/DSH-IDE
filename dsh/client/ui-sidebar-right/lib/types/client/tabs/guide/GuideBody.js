import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The guide tab's body: a chain host, and the guide it falls back to.
 *
 * The chain is the replacement seam. A product with its own idea of what an
 * empty sidebar should say registers into `sidebar.right.tab.guide`, and its entry
 * takes the whole body; with no entry, or with every entry declining, the guide
 * below renders. The shipped guide is the owner's fallback rather than a chain
 * entry of its own, so there is always exactly one body and the shipped one
 * cannot be outvoted by accident.
 *
 * The shipped guide is a muted compass over the pinned entry capsules every
 * registered type contributed, centred in the body (scrolling from the top when
 * taller than the pane), with no heading, as a browser start page shows its
 * doors without a caption. While at most four
 * capsules are visible, a capsule with a description shows it under the title;
 * a longer list drops every description to stay light. A More card follows
 * while `sidebar.right.tab.guide.actions` has registrations.
 * Picking one opens that type as a page
 * in this tab's place, so the guide is a doorway rather than a page that stays
 * open.
 */
import { useCallback, useState } from 'react';
import { Menu, ShortcutKeys, isDshIdeShell, openIdeTerminal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CompassGlyph, CubeGlyph } from "./GuideTitle.js";
import { GuideMoreIcon } from "./GuideMoreIcon.js";
import { FIXED_GUIDE_KIND, guideEntryId } from "./guide-pins.js";
import css from './GuideBody.module.css';
/** Entry count past which the guide drops the capsules' descriptions to stay light. */
const MAX_DESCRIBED_ENTRIES = 4;
/**
 * Run one Workbench command named by an IDE start door.
 * @param method - the command id the Workbench bus dispatches.
 */
function requestIde(method) {
    const bridge = globalThis.__DSH_IDE__;
    void bridge?.request?.(method);
}
/**
 * Open one IDE start door by the entry id its registration owns.
 * @param entry - guide card under the pointer.
 * @returns whether the IDE shell owned this card (the guide stays open for IDE doors).
 */
function openIdeStartEntry(entry) {
    if (!isDshIdeShell())
        return false;
    switch (entry.id) {
        case 'ide/files':
            requestIde('workbench.view.explorer');
            return true;
        case 'ide/terminal':
            void openIdeTerminal();
            return true;
        case 'ide/browser':
            requestIde('workbench.action.browser.open');
            return true;
        default: return false;
    }
}
/** One entry capsule: the contributing type's glyph and title, and its description while the guide is short. */
function EntryBox({ entry, described, onPick, shortcut }) {
    const Icon = entry.icon ?? CubeGlyph;
    const description = described ? entry.description?.() : undefined;
    return (_jsxs("button", { type: "button", className: css.entry, "data-sidebar-right-guide-entry": entry.kind, "aria-keyshortcuts": shortcut?.aria, onClick: () => { onPick(entry); }, children: [_jsx("span", { className: css.entryIcon, children: _jsx(Icon, { size: description === undefined ? 22 : 26, className: entry.icon === undefined ? css.placeholderInk : undefined }) }), _jsxs("span", { className: css.entryText, children: [_jsx("span", { className: css.entryTitle, children: entry.title() }), description !== undefined && _jsx("span", { className: css.entryDescription, children: description })] }), shortcut !== undefined && shortcut.keys.length > 0 && _jsx(ShortcutKeys, { keys: shortcut.keys })] }));
}
/** The guide's More card; its menu rows come from `sidebar.right.tab.guide.actions` and span at least the card width. */
function GuideMoreMenu({ label, entries, onOpen, onPinnedChange, renderSlot }) {
    const [open, setOpen] = useState(false);
    const onDismiss = useCallback(() => { setOpen(false); }, []);
    return (_jsx(Menu, { open: open, onClose: onDismiss, portal: true, autoFocus: true, minWidthFromAnchor: true, align: "end", className: css.moreAnchor, listClassName: css.moreMenu, anchor: (_jsxs("button", { type: "button", className: css.entry, "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(value => !value); }, children: [_jsx("span", { className: css.entryIcon, children: _jsx(GuideMoreIcon, {}) }), _jsx("span", { className: css.entryText, children: _jsx("span", { className: css.entryTitle, children: label }) })] })), children: renderSlot('sidebar.right.tab.guide.actions', { entries, onOpen, onPinnedChange, onDismiss }) }));
}
/** The shipped guide: the tab's own compass over the doors out of the column. */
function ShippedGuide({ children }) {
    return (_jsxs("div", { className: css.guide, "data-sidebar-right-guide": true, children: [_jsx("span", { className: css.hero, "aria-hidden": "true", children: _jsx(CompassGlyph, { size: 56 }) }), children] }));
}
/** The guide tab's body, replaceable through its chain child. */
export function GuideBody({ useTabInfo, useGuideEntries, renderSlot, renderSlotChain, useShortcuts, useEntryPins, useEntryActions, setPinned, t, }) {
    const shortcuts = useShortcuts(entries => entries);
    const { tab } = useTabInfo();
    const entries = useGuideEntries(entries => entries);
    const unpinned = useEntryPins(ids => ids);
    const hasEntryActions = useEntryActions(registered => registered);
    // A new page replaces the guide; a page already in its pane is revealed, and the guide then closes itself.
    const open = useCallback((kind) => {
        if (isDshIdeShell()) {
            if (kind === 'files') {
                requestIde('workbench.view.explorer');
                return;
            }
            if (kind === 'terminal') {
                void openIdeTerminal();
                return;
            }
            if (kind === 'browser') {
                requestIde('workbench.action.browser.open');
                return;
            }
        }
        tab.actions.openTab(kind, { replaceTab: true });
        tab.actions.close();
    }, [tab.actions]);
    // The IDE start page's doors are named by entry id: the registry stamps every card
    // with its registration's kind, so one guide-entry registration cannot carry one
    // destination kind per door.
    const pickEntry = useCallback((selected) => {
        if (openIdeStartEntry(selected))
            return;
        open(selected.kind);
    }, [open]);
    const openEntry = useCallback((id) => {
        const entry = entries.find(candidate => guideEntryId(candidate) === id);
        if (entry === undefined)
            return;
        if (openIdeStartEntry(entry))
            return;
        open(entry.kind);
    }, [entries, open]);
    const visibleEntries = entries.filter(entry => entry.kind === FIXED_GUIDE_KIND || !unpinned.includes(guideEntryId(entry)));
    const options = {
        hookContext: useTabInfo,
        fallback: (_jsxs(ShippedGuide, { children: [visibleEntries.map((entry) => {
                    const described = visibleEntries.length <= MAX_DESCRIBED_ENTRIES;
                    const description = described ? entry.description?.() : undefined;
                    return _jsx("div", { className: css.entryCell, children: renderSlot('sidebar.right.tab.guide.entry', {
                            entryId: entry.id, kind: entry.kind, title: entry.title(),
                            ...description === undefined ? {} : { description },
                        }, {
                            entryKey: entry.providerId, hookContext: useTabInfo,
                            fallback: _jsx(EntryBox, { entry: entry, described: described, shortcut: shortcuts.find(shortcut => shortcut.id === entry.commandId), onPick: pickEntry }),
                        }) }, JSON.stringify([entry.providerId, entry.id]));
                }), hasEntryActions && (_jsx(GuideMoreMenu, { label: t('tab.guide.more'), entries: entries.filter(entry => entry.kind !== FIXED_GUIDE_KIND)
                        .map(entry => ({ id: guideEntryId(entry), label: entry.title(), pinned: !unpinned.includes(guideEntryId(entry)) })), onOpen: openEntry, onPinnedChange: setPinned, renderSlot: renderSlot }))] })),
    };
    return renderSlotChain('sidebar.right.tab.guide', {}, options);
}
//# sourceMappingURL=GuideBody.js.map