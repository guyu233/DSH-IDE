import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { memo } from 'react';
import clsx from 'clsx';
import { IconChevronDownOutlineRegular, IconChevronUpOutlineRegular } from './icons/index.js';
import { TextShimmer } from './TextShimmer.js';
import css from './DisclosureRow.module.css';
/**
 * Render one disclosure header and its controlled expanded content.
 * An open row that is not expandable keeps its icon in place of the chevron and offers no toggle.
 * Shallow prop comparison requires stable callbacks and React nodes to skip unchanged renders.
 * @param props - Visual content, controlled state, and interaction policy.
 * @returns the disclosure row.
 */
export const DisclosureRow = memo(function DisclosureRow({ icon, title, open, expandable, onToggle, running = false, expandOnRowClick = false, previewChevron = expandable, keepContentWhenOpen = false, collapsedContent, headerAccessory, children, className, rowClassName, contentClassName, contentLayoutClassName, leadingClassName, chevronClassName, titleClassName, }) {
    const rowExpands = expandable && expandOnRowClick;
    const toggleFromLeading = (event) => {
        event.stopPropagation();
        onToggle();
    };
    const toggleFromRow = (event) => {
        const selection = event.currentTarget.ownerDocument.getSelection();
        if (event.detail > 0 && selection?.isCollapsed === false && event.currentTarget.contains(selection.anchorNode))
            return;
        onToggle();
    };
    const toggleFromKeyboard = (event) => {
        if (!rowExpands || (event.key !== 'Enter' && event.key !== ' '))
            return;
        event.preventDefault();
        onToggle();
    };
    const collapsedLeading = previewChevron
        ? (_jsxs(_Fragment, { children: [_jsx("span", { className: css.iconIdle, children: icon }), _jsx(IconChevronDownOutlineRegular, { className: clsx(chevronClassName, css.chevronHover) })] }))
        : icon;
    const leading = open && expandable
        ? _jsx(IconChevronUpOutlineRegular, { className: chevronClassName })
        : collapsedLeading;
    return (_jsxs("div", { className: clsx(css.root, className), "data-open": open || undefined, children: [_jsxs("div", { className: css.header, "data-disclosure-header": true, "data-has-accessory": !!headerAccessory || undefined, children: [_jsxs("div", { className: clsx(css.row, rowClassName), "data-disclosure-row": true, "data-expandable": rowExpands || undefined, role: rowExpands ? 'button' : undefined, tabIndex: rowExpands ? 0 : undefined, "aria-expanded": rowExpands ? open : undefined, onClick: rowExpands ? toggleFromRow : undefined, onKeyDown: rowExpands ? toggleFromKeyboard : undefined, children: [expandable && !rowExpands ? (_jsx("button", { type: "button", className: clsx(css.leading, leadingClassName), "aria-label": title, "aria-expanded": open, onClick: toggleFromLeading, children: leading })) : (_jsx("span", { className: clsx(css.leading, leadingClassName), children: leading })), _jsxs(TextShimmer, { active: running, className: contentClassName, contentClassName: contentLayoutClassName, children: [_jsx(TextShimmer, { className: clsx(css.title, titleClassName), children: title }), (keepContentWhenOpen || !open) && collapsedContent] })] }), headerAccessory] }), open && children] }));
});
//# sourceMappingURL=DisclosureRow.js.map