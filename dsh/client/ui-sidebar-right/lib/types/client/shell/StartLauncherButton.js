import { jsx as _jsx } from "react/jsx-runtime";
/**
 * IDE conversation-header Start doorway: left of the Session list toggle.
 * The Menu card is a pure launcher (GuideLauncher); picking an entry reveals
 * the Rightbar editor tab and opens that kind — never mounts a tool body here.
 */
import { useCallback, useEffect, useState } from 'react';
import { Button, Menu, Tooltip, isDshIdeShell, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CompassGlyph } from "../tabs/guide/GuideTitle.js";
import { GuideLauncher } from "../tabs/guide/GuideLauncher.js";
import css from './StartLauncherButton.module.css';
/** Event: open this Start card (optional external triggers). */
export const OPEN_START_LAUNCHER = 'dsh-ide:open-start-launcher';
/**
 * Compass control that opens the Start launcher card in the IDE shell only.
 * Card rows are preview-sized; More opens the full Start page in Rightbar.
 */
export function StartLauncherButton({ useGuideEntries, useEntryPins, useShortcuts, useEntryActions, setPinned, openTab, t, }) {
    const ide = isDshIdeShell();
    const [open, setOpen] = useState(false);
    const shortcuts = useShortcuts(entries => entries);
    const entries = useGuideEntries(entries => entries);
    const unpinned = useEntryPins(ids => ids);
    const hasEntryActions = useEntryActions(registered => registered);
    const close = useCallback(() => { setOpen(false); }, []);
    const toggle = useCallback(() => { setOpen(value => !value); }, []);
    const onOpen = useCallback((kind) => {
        setOpen(false);
        // IDE Integrated Browser — do not open a DSH Rightbar browser tab.
        if (kind === 'browser') {
            const bridge = globalThis.__DSH_IDE__;
            if (typeof bridge?.request === 'function') {
                // W3 bridge bus: Promise reply — only a real {ok:true} counts as handled.
                void bridge.request('workbench.action.browser.open', { args: [] }).then((result) => {
                    if (result?.ok !== true)
                        openTab(kind);
                });
                return;
            }
        }
        // openTab (launcher) places the dockkit page and publishes it to the IDE tabs.
        openTab(kind);
    }, [openTab]);
    const onMore = useCallback(() => { onOpen('guide'); }, [onOpen]);
    useEffect(() => {
        if (!ide)
            return;
        const onOpenLauncher = () => { setOpen(true); };
        window.addEventListener(OPEN_START_LAUNCHER, onOpenLauncher);
        return () => { window.removeEventListener(OPEN_START_LAUNCHER, onOpenLauncher); };
    }, [ide]);
    if (!ide)
        return null;
    const label = t('tab.guide.title');
    return (_jsx(Menu, { open: open, onClose: close, portal: true, autoFocus: true, align: "end", side: "bottom", className: css.anchor, listClassName: css.card, anchor: (_jsx(Tooltip, { label: label, side: "bottom", delayMs: 500, children: _jsx(Button, { size: "sm", className: css.button, "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open, "data-sidebar-right-start-launcher": "", onClick: toggle, children: _jsx(CompassGlyph, { size: 15, className: css.icon }) }) })), children: _jsx(GuideLauncher, { compact: true, preview: true, entries: entries, unpinned: unpinned, shortcuts: shortcuts, hasEntryActions: hasEntryActions, moreLabel: t('tab.guide.more'), onOpen: onOpen, onMore: onMore, setPinned: setPinned }) }));
}
//# sourceMappingURL=StartLauncherButton.js.map