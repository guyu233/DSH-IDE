import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** The shell executor's settings page: the limits every command the agent runs is bound by. */
import { useCallback } from 'react';
import { SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { formLabels } from "./locales.js";
/**
 * Render the shell executor's one-liner or its settings form, as the Plugins page asks.
 * @param props - the view asked for, locale copy, the form snapshot, and its actions.
 * @returns the one-liner, or the form.
 */
export function ShellCard(props) {
    const { t, edit, resetField } = props;
    const state = props.useShellCard(snapshot => snapshot);
    const onEditTimeoutMs = useCallback((text) => { edit('timeoutMs', text); }, [edit]);
    const onResetTimeoutMs = useCallback(() => { resetField('timeoutMs'); }, [resetField]);
    const onEditMaxOutputBytes = useCallback((text) => { edit('maxOutputBytes', text); }, [edit]);
    const onResetMaxOutputBytes = useCallback(() => { resetField('maxOutputBytes'); }, [resetField]);
    if (props.view === 'summary')
        return t('description');
    const disabled = !state.writable;
    return (_jsxs(SettingsForm, { flushStart: true, labels: formLabels(t), state: state, onSave: props.save, onDiscard: props.discard, children: [_jsx(SettingsValueField, { id: "plugin-config-shell-timeout", label: t('timeoutMs'), hint: t('timeoutMsHint'), overriddenLabel: t('overridden'), resetLabel: t('reset'), invalidLabel: t('invalidNumber'), numeric: true, disabled: disabled, ...state.timeoutMs, onEdit: onEditTimeoutMs, onReset: onResetTimeoutMs }), _jsx(SettingsValueField, { id: "plugin-config-shell-output", label: t('maxOutputBytes'), hint: t('maxOutputBytesHint'), overriddenLabel: t('overridden'), resetLabel: t('reset'), invalidLabel: t('invalidNumber'), numeric: true, disabled: disabled, ...state.maxOutputBytes, onEdit: onEditMaxOutputBytes, onReset: onResetMaxOutputBytes })] }));
}
//# sourceMappingURL=ShellCard.js.map