import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Shared toolbar warning trigger and non-modal anchored details list. */
import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, IconCloseOutlineRegular, IconWarningTriangleOutlineRegular, Tooltip, useDismissOnOutsidePointer } from '@deepseek-ai/dsh-client-ui-primitives/client';
import common from './TextPreview.module.css';
import css from './WarningNotice.module.css';
/**
 * Render a toolbar warning trigger and an anchored non-modal details list.
 * @param props - non-empty detail items, localized labels, DOM marker, and document portal.
 * @returns the warning button and its anchored details dialog while expanded.
 */
export function WarningNotice({ items, triggerLabel, title, description, countLabel, closeLabel, marker, Portal, }) {
    const [open, setOpen] = useState(false);
    const anchor = useRef(null);
    const panel = useRef(null);
    const id = useId();
    const anchorName = `--dsh-warning-notice-${id.replace(/[^\w-]/g, '')}`;
    useDismissOnOutsidePointer(anchor, open, () => { setOpen(false); }, panel);
    const closeDetails = useCallback(() => {
        setOpen(false);
        anchor.current?.querySelector('button')?.focus();
    }, []);
    useLayoutEffect(() => {
        if (!open)
            return;
        panel.current?.focus();
    }, [open]);
    return _jsxs(_Fragment, { children: [_jsx(Tooltip, { label: triggerLabel, side: "bottom", delayMs: 500, disabled: open, children: _jsx("span", { ref: anchor, style: { anchorName }, className: css.anchor, "data-office-font-warning": marker === 'office-font' ? '' : undefined, "data-pdf-page-warning": marker === 'pdf-page' ? '' : undefined, children: _jsx("button", { type: "button", className: clsx(common.tool, css.warning), "aria-label": triggerLabel, "aria-expanded": open, "aria-controls": open ? id : undefined, "aria-haspopup": "dialog", onClick: () => { setOpen(value => !value); }, children: _jsx(IconWarningTriangleOutlineRegular, {}) }) }) }), open && _jsx(Portal, { children: _jsxs("div", { ref: panel, id: id, role: "dialog", "aria-labelledby": `${id}-title`, "aria-describedby": `${id}-description`, tabIndex: -1, className: css.panel, style: { positionAnchor: anchorName }, onKeyDown: (event) => { if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        closeDetails();
                    } }, onBlur: (event) => {
                        if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)
                            && !anchor.current?.contains(event.relatedTarget))
                            setOpen(false);
                    }, children: [_jsxs("div", { className: css.panelHeader, children: [_jsx("h3", { id: `${id}-title`, children: title }), _jsx(Button, { size: "sm", "aria-label": closeLabel, onClick: closeDetails, icon: _jsx(IconCloseOutlineRegular, {}) })] }), _jsx("p", { id: `${id}-description`, className: css.description, children: description }), _jsx("p", { className: css.count, children: countLabel }), _jsx("ul", { className: css.items, children: items.map(item => _jsx("li", { children: item }, item)) })] }) })] });
}
//# sourceMappingURL=WarningNotice.js.map