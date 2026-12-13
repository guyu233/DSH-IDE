import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Controlled native checkbox with a caller-owned visible and accessible label. */
import clsx from 'clsx';
import { IconCheckOutlineRegular } from "./icons/index.js";
import css from './Checkbox.module.css';
/**
 * Render a labeled checkbox with native keyboard and form semantics.
 * @param props.checked - current checked state.
 * @param props.onChange - receives the requested checked state.
 * @param props.label - localized visible and accessible label.
 * @param props.disabled - whether the control refuses changes.
 * @param props.title - optional localized hover text.
 * @param props.className - extra class for the label's placement.
 * @param props.modalAutofocus - designate the input for the owning Modal's initial focus without React autoFocus.
 * @param props.indeterminate - show the mixed state of a group toggle whose members are partly checked; native
 * semantics expose it as `mixed` to assistive technology.
 * @returns the label containing its checkbox.
 */
export function Checkbox({ checked, onChange, label, disabled = false, title, className, modalAutofocus = false, indeterminate = false }) {
    return (_jsxs("label", { className: clsx(css.checkbox, className), title: title, children: [_jsxs("span", { className: css.control, children: [_jsx("input", { type: "checkbox", checked: checked, disabled: disabled, ref: (element) => { if (element !== null)
                            element.indeterminate = indeterminate; }, "data-modal-autofocus": modalAutofocus || undefined, onChange: (event) => { onChange(event.target.checked); } }), _jsx("span", { className: css.mark, "aria-hidden": "true", children: _jsx(IconCheckOutlineRegular, { size: 12 }) }), _jsx("span", { className: css.dash, "aria-hidden": "true" })] }), _jsx("span", { children: label })] }));
}
//# sourceMappingURL=Checkbox.js.map