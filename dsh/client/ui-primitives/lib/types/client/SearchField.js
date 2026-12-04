import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import clsx from 'clsx';
import { IconCloseFillRegular, IconSearchOutlineRegular } from "./icons/index.js";
import css from './SearchField.module.css';
/**
 * Render a controlled search input.
 * @param props - localized labels, input value and attributes, and optional clear button.
 * @returns the search control with refs to its wrapper and native input.
 */
export function SearchField({ inputRef, rootRef, className, placeholder, value, onChange, clearLabel, onClear, ...input }) {
    return (_jsxs("div", { ref: rootRef, "data-search-field": "", className: clsx(css.field, className), children: [_jsx("span", { className: css.leading, "aria-hidden": "true", children: _jsx(IconSearchOutlineRegular, { size: 14 }) }), _jsx("input", { ...input, ref: inputRef, className: css.input, type: "text", placeholder: placeholder, value: value, onChange: (event) => { onChange(event.currentTarget.value); } }), clearLabel !== undefined && (_jsx("button", { type: "button", className: css.clear, "aria-label": clearLabel, onClick: (event) => {
                    event.stopPropagation();
                    onClear();
                }, children: _jsx(IconCloseFillRegular, {}) }))] }));
}
//# sourceMappingURL=SearchField.js.map