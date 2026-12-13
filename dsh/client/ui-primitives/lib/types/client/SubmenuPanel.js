import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Portaled child menu presentation; interaction state belongs to useMenuSubmenu. */
import { useCallback } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { getFloatingPortalRoot } from "./floatingPortalRoot.js";
import { menuHoverAllowed } from "./useMenuSubmenu.js";
import { menuIconColumns, MenuRow, renderMenuDecoration } from "./MenuRow.js";
import { IconChevronLeftOutlineRegular } from "./icons/index.js";
import { MenuSurface } from "./MenuSurface.js";
import css from './Menu.module.css';
/** Name the parent card anchor, and hide the child card until its layout is known. */
function anchors(submenu, hidden) {
    return { '--dsh-submenu-parent': submenu.parentAnchor, ...hidden ? { visibility: 'hidden' } : {} };
}
/** One child entry row, with its own click handler bound to that entry's id. */
function SubmenuEntryRow({ item, reserveIcon, onSelect }) {
    const select = useCallback(() => { onSelect?.(item.id); }, [item.id, onSelect]);
    return (_jsx(MenuRow, { icon: item.icon, reserveIcon: reserveIcon, disabled: item.disabled, danger: item.danger, shortcut: item.shortcut, onClick: select, children: item.label }));
}
/** Render one child list with a non-selecting back row in single-page placement.
 * @param props - active entry, submenu operations, and shared row presentation options.
 * @returns a body portal that preserves child DOM identity across placement changes.
 */
export function SubmenuPanel({ entry, submenu, compact, dense, contextual, backLabel, onSelect, onClose, afterSelection }) {
    const columns = menuIconColumns(entry.submenu, contextual);
    const onPanelPointerLeave = useCallback((event) => {
        if (menuHoverAllowed(event))
            submenu.leave();
    }, [submenu]);
    const onPanelContextMenu = useCallback((event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
    }, [onClose]);
    const onPanelClick = useCallback((event) => {
        event.stopPropagation();
        afterSelection();
    }, [afterSelection]);
    return createPortal(_jsxs(MenuSurface, { ref: submenu.panelRef, compact: compact, className: clsx(css.submenu, css.scrollable, dense && css.denseList, compact && css.compactList), style: anchors(submenu, submenu.hidden), "data-submenu-layout": submenu.measured ? submenu.page ? 'page' : 'side' : undefined, "data-contextual": contextual ? '' : undefined, role: "menu", onPointerEnter: submenu.cancelClose, onPointerLeave: onPanelPointerLeave, onContextMenu: contextual ? onPanelContextMenu : undefined, onClick: onPanelClick, children: [submenu.page && _jsxs(_Fragment, { children: [_jsx(MenuRow, { "data-menu-back": "", icon: _jsx(IconChevronLeftOutlineRegular, { className: css.check }), onClick: submenu.returnToParent, children: backLabel }), _jsx("div", { className: css.separator, role: "separator" })] }), _jsx("div", { className: css.viewport, role: "presentation", children: entry.submenu.map(sub => 'type' in sub ? renderMenuDecoration(sub)
                    : _jsx(SubmenuEntryRow, { item: sub, reserveIcon: columns.has(sub), onSelect: onSelect }, sub.id)) })] }), getFloatingPortalRoot());
}
//# sourceMappingURL=SubmenuPanel.js.map