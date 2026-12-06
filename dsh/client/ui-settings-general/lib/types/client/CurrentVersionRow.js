import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Installed release version in General Settings, with hidden 5-click unlock in Desktop. */
import { useCallback, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './CurrentVersionRow.module.css';
const UNLOCK_CLICKS_REQUIRED = 5;
/**
 * Render the version embedded by the client build; clicking 5 times in Desktop opens the unlock confirmation.
 * @param props - runtime share, localized copy, and channel observation with optional Desktop unlock controls.
 * @returns the current release label and confirmation modal, or nothing when build metadata is absent.
 */
export function CurrentVersionRow({ t, useChannel, unlock }) {
    const snapshot = useChannel(value => value);
    const [clicks, setClicks] = useState(0);
    const [confirming, setConfirming] = useState(false);
    const dismiss = useCallback(() => { setConfirming(false); }, []);
    const confirmUnlock = useCallback(() => {
        setConfirming(false);
        /* v8 ignore next -- the confirmation renders only behind a channel state that carries the injected unlock */
        if (unlock === undefined)
            return;
        void unlock();
    }, [unlock]);
    const version = process.env.DSH_CLIENT_VERSION;
    if (version === undefined)
        return null;
    const state = snapshot.state;
    const canUnlock = unlock !== undefined
        && state !== undefined
        && !state.unlocked
        && !state.changing
        && state.error === undefined
        && snapshot.pending === undefined
        && !snapshot.failed;
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: css.row, onClick: canUnlock ? () => {
                    const next = clicks + 1;
                    if (next >= UNLOCK_CLICKS_REQUIRED) {
                        setClicks(0);
                        setConfirming(true);
                    }
                    else {
                        setClicks(next);
                    }
                } : undefined, children: t('general.currentVersion', { version }) }), canUnlock && (_jsx(Modal, { open: confirming, tone: "warning", title: t('desktop.channel.unlock.title'), description: t('desktop.channel.unlock.description'), closeLabel: t('close'), onClose: dismiss, backdropBlur: false, footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", "data-modal-autofocus": true, onClick: dismiss, children: t('desktop.channel.unlock.cancel') }), _jsx(Button, { variant: "primary", onClick: confirmUnlock, children: t('desktop.channel.unlock.confirm') })] })) }))] }));
}
//# sourceMappingURL=CurrentVersionRow.js.map