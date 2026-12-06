import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** API key field: an editable draft, or a saved key shown read-only until its replace action. */
import { useState } from 'react';
import { IconEditOutlineRegular, IconTrashOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import styles from './ModelsSection.module.css';
const EYE_CONTOUR = 'M1.5 8C2.9 5.25 5.25 3.5 8 3.5C10.75 3.5 13.1 5.25 14.5 8C13.1 10.75 10.75 12.5 8 12.5C5.25 12.5 2.9 10.75 1.5 8Z';
const EYE_PATH = `${EYE_CONTOUR}M10 8C10 9.1 9.1 10 8 10C6.9 10 6 9.1 6 8C6 6.9 6.9 6 8 6C9.1 6 10 6.9 10 8Z`;
const EYE_OFF_PATH = `${EYE_CONTOUR}M2.5 2.5L13.5 13.5`;
const MASK = '•';
/** Read-only text of a saved key whose credential provider reports no preview. */
const SAVED_KEY_MASK = MASK.repeat(8);
/**
 * Show a saved key as read-only text with replace and clear actions. The replace
 * action opens the input; focus leaving the field or Enter returns a draft that
 * passes validation to read-only text. Without a saved key the input is always shown.
 * Only a nonempty draft can be revealed.
 * @param props - current draft, saved-key state, input attributes, and translated control labels.
 * @returns the read-only row, or a password input with an optional reveal button.
 */
export function ApiKeyInput({ value, saved, invalid = false, t, ...props }) {
    // `returned` is the read-only row reached with Enter: its replace button takes the focus the input held.
    const [mode, setMode] = useState('readOnly');
    const [revealedValue, setRevealedValue] = useState();
    if (saved !== undefined && mode !== 'editing') {
        const { clear } = saved;
        return (_jsxs("div", { className: styles['keyDisplay'], children: [_jsx("span", { className: styles['keyDisplayValue'], children: value === '' ? saved.masked ?? SAVED_KEY_MASK : MASK.repeat(Array.from(value.trim()).length) }), _jsx(Tooltip, { label: t('keyReplace'), side: "top", portal: true, children: _jsx("button", { type: "button", className: styles['iconButton'], "aria-label": t('keyReplace'), autoFocus: mode === 'returned', disabled: props.disabled, onClick: () => { setMode('editing'); }, children: _jsx(IconEditOutlineRegular, { size: 14 }) }) }), clear === undefined ? null : _jsx(Tooltip, { label: t('keyClear'), side: "top", portal: true, children: _jsx("button", { type: "button", className: `${styles['iconButton']} ${styles['iconButtonDanger']}`, "aria-label": t('keyClear'), disabled: props.disabled, onClick: () => {
                            // The input that replaces this row takes the focus this button held.
                            setMode('editing');
                            clear();
                        }, children: _jsx(IconTrashOutlineRegular, { size: 14 }) }) })] }));
    }
    const canReveal = value.length > 0 && props.disabled !== true;
    const revealed = canReveal && revealedValue === value;
    const settles = saved !== undefined && !invalid;
    // The draft is masked again the next time the input opens.
    const leave = (next) => {
        setRevealedValue(undefined);
        setMode(next);
    };
    return (_jsxs("div", { className: styles['keyInput'], onBlur: (event) => {
            // The reveal button belongs to the field. A deactivated window keeps the
            // input, so a key copied in another window can be pasted on return.
            if (!settles || event.currentTarget.contains(event.relatedTarget) || !document.hasFocus())
                return;
            leave('readOnly');
        }, children: [_jsx("input", { ...props, className: `${styles['input']} ${canReveal ? styles['keyInputFilled'] : ''}`, type: revealed ? 'text' : 'password', autoComplete: "new-password", value: value, placeholder: saved === undefined ? props.placeholder : t('keyReplacementPlaceholder'), "aria-invalid": invalid, autoFocus: mode === 'editing' || props.autoFocus === true, onKeyDown: (event) => {
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !settles)
                        return;
                    // The key's own activation would otherwise reach the replace button that takes focus.
                    event.preventDefault();
                    leave('returned');
                }, onChange: (event) => {
                    setRevealedValue(undefined);
                    props.onChange?.(event);
                } }), !canReveal ? null : _jsx("button", { type: "button", className: styles['keyToggle'], "aria-label": t(revealed ? 'keyHide' : 'keyReveal'), "aria-pressed": revealed, 
                // Safari gives a clicked button no focus, so the input would report focus leaving the field.
                onMouseDown: (event) => { event.preventDefault(); }, onClick: () => { setRevealedValue(revealed ? undefined : value); }, children: _jsx("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", "aria-hidden": "true", children: _jsx("path", { d: revealed ? EYE_OFF_PATH : EYE_PATH }) }) })] }));
}
//# sourceMappingURL=ApiKeyInput.js.map