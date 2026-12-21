import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** General settings row for the switch that turns on the new file preview. */
import { useCallback, useState } from 'react';
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './SettingsRow.module.css';
/**
 * Render the accepted value; a refused or failed write keeps it and shows an error.
 * @param props - settings hook, writer and localized copy.
 * @returns the General settings row.
 */
export function SettingsRow({ useNewFilePreview, setEnabled, t }) {
    const { value, status, writable } = useNewFilePreview(snapshot => snapshot);
    const [write, setWrite] = useState('idle');
    const change = useCallback((enabled) => {
        setWrite('pending');
        void setEnabled(enabled)
            .then(accepted => accepted ? 'idle' : 'failed', () => 'failed')
            .then(setWrite);
    }, [setEnabled]);
    return _jsxs("div", { className: css.row, children: [_jsxs("div", { children: [_jsx("div", { className: css.title, children: t('settings.title') }), write === 'failed' && _jsx("div", { className: css.error, role: "alert", children: t('settings.error') })] }), _jsx(Switch, { label: t('settings.title'), checked: value?.newFilePreview === true, disabled: write === 'pending' || status !== 'ready' || !writable, onChange: change })] });
}
//# sourceMappingURL=SettingsRow.js.map