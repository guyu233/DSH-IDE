import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** A recoverable read failure beside the affected controls. */
import { useCallback, useEffect, useState } from 'react';
import { Toast } from './Toast.js';
import { IconWarningOutlineRegular } from './icons/index.js';
import { Button } from './Button.js';
import { RetryLabel } from './RetryLabel.js';
import { IconChevronDownOutlineRegular } from './icons/index.js';
import css from './FailureNotice.module.css';
/**
 * Retain a failed read during a manual retry. The owner publishes loading synchronously and clears the message on success.
 * @param message - localized error, absent during loading and after recovery.
 * @param loading - whether the read is pending.
 * @param retry - starts another read.
 * @returns The notice message and action feedback, including one toast per failed retry.
 */
export function useRetryNotice(message, loading, retry) {
    const [held, setHeld] = useState();
    const [elapsed, setElapsed] = useState(false);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        if (held === undefined)
            return;
        const timer = window.setTimeout(() => { setElapsed(true); }, 400);
        return () => { window.clearTimeout(timer); };
    }, [held]);
    if (held !== undefined && !loading && (elapsed || message === undefined)) {
        setHeld(undefined);
        setElapsed(false);
        setFailed(message !== undefined);
    }
    if (failed && (loading || message === undefined))
        setFailed(false);
    return {
        message: message ?? held,
        retryBusy: held !== undefined || loading,
        retryFailed: failed,
        onRetry: () => {
            setFailed(false);
            setHeld(message);
            retry();
        },
    };
}
/**
 * Show a localized message and optional retry action. Expanded diagnostics follow the summary and precede the retry action.
 * @param props - message, action, announcement priority and optional diagnostic content.
 * @returns The inline notice.
 */
export function FailureNotice({ message, retryLabel, retryAriaLabel, retryDisabled, retryBusy, retryFailed, onRetry, children, role = 'alert', className, ...root }) {
    const [dismissed, setDismissed] = useState(false);
    const dismiss = useCallback(() => { setDismissed(true); }, []);
    if (dismissed && !retryFailed)
        setDismissed(false);
    const [expanded, setExpanded] = useState(false);
    return (_jsxs("div", { className: className === undefined ? css.notice : `${css.notice} ${className}`, ...root, children: [retryFailed && !dismissed && _jsx(Toast, { text: message, icon: _jsx(IconWarningOutlineRegular, {}), onDone: dismiss }), _jsx("span", { className: css.message, role: role, children: children === undefined ? message : (_jsxs("button", { type: "button", className: css.toggle, "aria-expanded": expanded, onClick: () => { setExpanded(value => !value); }, children: [message, _jsx(IconChevronDownOutlineRegular, { size: 12, "aria-hidden": "true" })] })) }), children !== undefined && _jsx("div", { className: css.details, hidden: !expanded, children: children }), retryLabel !== undefined && onRetry !== undefined && (_jsx(Button, { variant: "outline", size: "sm", "aria-label": retryAriaLabel ?? retryLabel, "aria-busy": retryBusy, disabled: retryDisabled || retryBusy, onClick: onRetry, children: _jsx(RetryLabel, { busy: retryBusy === true, label: retryLabel }) }))] }));
}
//# sourceMappingURL=FailureNotice.js.map