import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Save staged plugin edits only on explicit submission. Unmount discards them. Hide controls when the Host
 * stops serving the namespace.
 * @see [Component catalog](../../../README.md#component-catalog)
 */
import { useEffect, useRef } from 'react';
import css from './SettingsForm.module.css';
/**
 * Render one plugin's settings form.
 * @param props - the form's copy, state, controls, optional leading-inset normalization, and save and discard actions.
 * @returns the form, or the unavailable line while the namespace is not served.
 */
export function SettingsForm(props) {
    const { state, labels } = props;
    const discard = useRef(props.onDiscard);
    discard.current = props.onDiscard;
    useEffect(() => () => { discard.current(); }, []);
    if (!state.available)
        return _jsx("p", { className: css.unavailable, role: "status", children: labels.unavailable });
    const blocked = !state.dirty || state.invalid || state.saving;
    return (_jsxs("div", { className: css.form, "data-flush-start": props.flushStart || undefined, children: [!state.writable ? _jsx("p", { className: css.readOnly, role: "status", children: labels.readOnly }) : null, props.children, _jsxs("div", { className: css.footer, children: [state.failed ? _jsx("p", { className: css.failed, role: "status", children: labels.saveFailed }) : null, _jsx("button", { type: "button", className: css.save, disabled: blocked, onClick: props.onSave, children: state.saving ? labels.saving : labels.save })] })] }));
}
//# sourceMappingURL=SettingsForm.js.map