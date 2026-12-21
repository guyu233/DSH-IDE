import { jsx as _jsx } from "react/jsx-runtime";
import { useCallback } from 'react';
import { Button, IconPanelLeftOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './ExpandButton.module.css';
/** Expands the collapsed main sidebar; desktop hides it while expanded. */
export function ExpandButton({ t, useShortcuts, useSidebarCollapsed, toggleSidebar, useMobile }) {
    const shortcut = useShortcuts(entries => entries.find(entry => entry.id === 'sidebar.left.toggle'));
    const collapsed = useSidebarCollapsed(value => value);
    const mobile = useMobile();
    const expand = useCallback(() => { toggleSidebar(); }, [toggleSidebar]);
    if (!collapsed && !mobile)
        return null;
    return (_jsx(Tooltip, { label: t('chrome.expandMain'), shortcutKeys: shortcut?.keys, side: "bottom", delayMs: 500, disabled: !collapsed, children: _jsx(Button, { size: "sm", className: css.button, disabled: !collapsed, "aria-label": t('chrome.expandMainAria'), "aria-keyshortcuts": shortcut?.aria, "data-main-sidebar-expand": true, onClick: expand, children: _jsx(IconPanelLeftOutlineRegular, { className: css.icon }) }) }));
}
//# sourceMappingURL=ExpandButton.js.map