import { jsx as _jsx } from "react/jsx-runtime";
// Switch: two-state toggle. `label` is required and has no default, so a render
// site cannot ship the control without an accessible name.
import clsx from 'clsx';
import css from './Switch.module.css';
/**
 * Render a toggle switch.
 * @param props.checked - the current state; the control is fully controlled.
 * @param props.onChange - called with the state the click asks for.
 * @param props.label - localized accessible name, owned by the render site.
 * @param props.disabled - whether the control refuses input; owners also set it
 * while a write is in flight, not only when a deployment locks the toggle.
 * @param props.title - localized hover text, typically why the toggle is locked.
 * @param props.className - extra class for layout placement.
 * @param props.autoFocus - whether the control takes focus when it mounts enabled.
 * @param props.describedBy - id of the element that describes the control.
 * @returns the switch element.
 */
export function Switch({ checked, onChange, label, disabled = false, title, className, autoFocus, describedBy }) {
    return (_jsx("button", { type: "button", role: "switch", "aria-checked": checked, "aria-label": label, "aria-describedby": describedBy, title: title, disabled: disabled, autoFocus: autoFocus, className: clsx(css.switch, className), onClick: () => { onChange(!checked); }, children: _jsx("span", { className: css.thumb }) }));
}
//# sourceMappingURL=Switch.js.map