import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import clsx from 'clsx';
import { IconInspectOutlineRegular } from './icons/index.js';
import css from './InspectButton.module.css';
/**
 * Render the in-flow pill that opens a process row's inspector record. It
 * stays hidden until a `[data-inspect-scope]` ancestor is hovered or
 * the button has keyboard focus; touch-only devices always show it.
 * @param props - Label, action and placement class.
 * @returns the inspect button.
 */
export function InspectButton({ label, onClick, className }) {
    return (_jsxs("button", { type: "button", className: clsx(css.button, className), onClick: onClick, children: [_jsx(IconInspectOutlineRegular, {}), label] }));
}
//# sourceMappingURL=InspectButton.js.map