import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Formatted hover notice that keeps the pending approval unanswered. */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button, IconWarningOutlineRegular, MenuSurface, Tag, isBehindModal, observeComposition, useDismissOnOutsidePointer, usePointerGrace, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './ApprovalPanel.module.css';
/**
 * Present caller-owned risks on hover, keyboard focus, or touch activation.
 * @param props Localized warning content and the portal that places the hover card in the application document.
 * @returns The warning tag and its readable, nonmodal hover card.
 */
export function ApprovalWarning({ warning, Portal }) {
    const [open, setOpen] = useState(false);
    const anchor = useRef(null);
    const panel = useRef(null);
    const id = useId();
    const titleId = useId();
    const anchorName = `--dsh-approval-warning-${id.replace(/[^\w-]/g, '')}`;
    useDismissOnOutsidePointer(anchor, open, setOpen, panel);
    const { arm: armClose, cancel: cancelClose } = usePointerGrace(() => {
        if (anchor.current?.matches(':focus-visible')
            || (panel.current?.contains(document.activeElement) && document.activeElement?.matches(':focus-visible')))
            return;
        setOpen(false);
    });
    const show = useCallback(() => {
        if (isBehindModal(anchor.current))
            return;
        cancelClose();
        setOpen(true);
    }, [cancelClose]);
    const enter = useCallback((event) => {
        if (event.pointerType === 'touch' || !window.matchMedia('(any-hover: hover)').matches)
            return;
        show();
    }, [show]);
    const leave = useCallback((event) => {
        if (event.pointerType !== 'touch')
            armClose();
    }, [armClose]);
    const blur = useCallback((event) => {
        const next = event.relatedTarget;
        if (anchor.current?.contains(next) || panel.current?.contains(next))
            return;
        cancelClose();
        setOpen(false);
    }, [cancelClose]);
    const showOnFocusVisible = useCallback((event) => {
        if (event.currentTarget.matches(':focus-visible'))
            show();
    }, [show]);
    useEffect(() => {
        if (!open)
            return;
        const composition = observeComposition(document);
        const close = () => { cancelClose(); setOpen(false); };
        const focusOutside = (event) => {
            const target = event.target;
            if (!anchor.current?.contains(target) && !panel.current?.contains(target))
                close();
        };
        const visibilityChanged = () => { if (document.visibilityState === 'hidden')
            close(); };
        const dismiss = (event) => {
            if (composition.guards(event) || isBehindModal(anchor.current) || event.defaultPrevented
                || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.key !== 'Escape')
                return;
            event.preventDefault();
            event.stopPropagation();
            if (event.repeat)
                return;
            cancelClose();
            if (panel.current?.contains(document.activeElement))
                anchor.current?.focus();
            setOpen(false);
        };
        document.addEventListener('keydown', dismiss, true);
        document.addEventListener('focusin', focusOutside);
        document.addEventListener('visibilitychange', visibilityChanged);
        window.addEventListener('blur', close);
        return () => {
            document.removeEventListener('keydown', dismiss, true);
            document.removeEventListener('focusin', focusOutside);
            document.removeEventListener('visibilitychange', visibilityChanged);
            window.removeEventListener('blur', close);
            composition.dispose();
        };
    }, [open, cancelClose]);
    return _jsxs(_Fragment, { children: [_jsx(Button, { ref: anchor, size: "sm", className: css.warningTrigger, style: { anchorName }, "aria-haspopup": "dialog", "aria-expanded": open, "aria-controls": open ? id : undefined, onClick: show, onPointerEnter: enter, onPointerLeave: leave, onFocus: showOnFocusVisible, onBlur: blur, children: _jsxs(Tag, { tone: "warning", className: css.warningTag, children: [_jsx(IconWarningOutlineRegular, { size: 12 }), warning.label] }) }), open && _jsx(Portal, { children: _jsxs(MenuSurface, { ref: panel, id: id, role: "dialog", "aria-labelledby": titleId, tabIndex: -1, className: css.warningPopover, style: { positionAnchor: anchorName }, onPointerEnter: enter, onPointerLeave: leave, onFocus: cancelClose, onBlur: blur, children: [_jsx("h3", { id: titleId, className: css.warningTitle, children: warning.title }), warning.detail.split('\n\n').map(paragraph => _jsx("p", { children: paragraph }, paragraph))] }) })] });
}
//# sourceMappingURL=ApprovalWarning.js.map