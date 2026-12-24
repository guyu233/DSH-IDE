import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Shared retry indicator for inline notices and menu footers. */
import { StateDot } from "./StateDot.js";
import css from './RetryLabel.module.css';
/**
 * Reserve the localized action width while the request is pending.
 * @param props - retry text and pending state.
 * @returns The action label or a centered spinner.
 */
export function RetryLabel({ label, busy }) {
    return (_jsxs("span", { className: css.retry, children: [_jsx("span", { "aria-hidden": busy, children: label }), busy && _jsx(StateDot, { state: "ongoing", size: 13 })] }));
}
//# sourceMappingURL=RetryLabel.js.map