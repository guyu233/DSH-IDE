import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import styles from './ModelsSection.module.css';
/**
 * Render the notes and the action row.
 * @param props - labels, commit state, the two actions, and the card's notes as children.
 * @returns the footer.
 */
export function EditorFooter(props) {
    const { t } = props;
    return (_jsxs("div", { className: `${styles['editorFooter']} ${props.sticky === true ? styles['editorFooterSticky'] : ''}`, children: [_jsx("div", { className: styles['editorNotes'], children: props.children }), _jsxs("div", { className: styles['editorActions'], children: [_jsx("button", { type: "button", className: styles['secondaryButton'], disabled: props.busy, onClick: props.onCancel, children: t(props.cancelLabelKey ?? 'cancel') }), _jsx("button", { type: "button", className: styles['primaryButton'], disabled: props.submitDisabled, onClick: props.onSubmit, children: props.busy ? t(props.submitBusyLabelKey) : t(props.submitLabelKey) })] })] }));
}
//# sourceMappingURL=EditorFooter.js.map