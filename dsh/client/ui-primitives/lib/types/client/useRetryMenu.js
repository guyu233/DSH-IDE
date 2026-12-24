import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Retry feedback for menus backed by a remote list of choices. */
import { useEffect, useId, useState } from 'react';
import { RetryLabel } from "./RetryLabel.js";
import css from './useRetryMenu.module.css';
/**
 * Keep the current choices visible during a retry and route the footer action separately from selection.
 * @param items - available choices, including any saved value.
 * @param onSelect - handles ordinary choices and owns menu dismissal.
 * @param retry - optional request state and action.
 * @returns Menu props with an inline retry spinner for at least 800 ms after a retry.
 */
export function useRetryMenu(items, onSelect, retry) {
    const id = useId();
    const [held, setHeld] = useState();
    const [minimumElapsed, setMinimumElapsed] = useState(false);
    useEffect(() => {
        if (!held)
            return;
        const timer = window.setTimeout(() => { setMinimumElapsed(true); }, 800);
        return () => { window.clearTimeout(timer); };
    }, [held]);
    if (minimumElapsed && !retry?.loading) {
        setHeld(undefined);
        setMinimumElapsed(false);
    }
    const choices = held ?? items;
    if (!retry || (!held && !retry.failed && !retry.loading))
        return { items, onSelect };
    const busy = !!held || retry.loading;
    let actionId = id;
    while (choices.some(item => item.id === actionId))
        actionId += '-';
    const label = (_jsxs("span", { className: css.feedback, role: "status", "aria-busy": busy, "aria-label": busy ? retry.loadingLabel : undefined, children: [_jsx("span", { className: css.message, children: held || retry.failed ? retry.message : retry.loadingLabel }), _jsx("span", { className: css.action, children: _jsx(RetryLabel, { busy: busy, label: retry.retryLabel }) })] }));
    return {
        items: choices,
        footer: [{ id: actionId, label, disabled: busy }],
        onSelect(key) {
            if (key !== actionId) {
                onSelect(key);
                return;
            }
            if (busy)
                return;
            setHeld(items);
            retry.onRetry();
        },
    };
}
//# sourceMappingURL=useRetryMenu.js.map