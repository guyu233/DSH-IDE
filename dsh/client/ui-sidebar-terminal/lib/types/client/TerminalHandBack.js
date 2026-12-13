import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Hand-back of a taken-over Agent terminal: the floating action, its foreground confirmation and its failure notice. */
import { useCallback, useRef, useState } from 'react';
import { Button, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './terminal.module.css';
/**
 * Offer to return a taken-over Agent terminal to its Agent. The Host asks for confirmation when the shell does not
 * own the foreground; the changed control arrives through the view state, whose owner then stops rendering this.
 * @param props - the terminal model and translated copy.
 * @returns the action over the top-right corner of the screen, with its confirmation dialog and failure notice.
 */
export function TerminalHandBack({ model, t }) {
    const [confirming, setConfirming] = useState(false);
    const [failure, setFailure] = useState();
    // One request at a time. The controls stay enabled, because a disabled button would drop keyboard focus.
    const requesting = useRef(false);
    const handBack = useCallback(async (confirmed) => {
        if (requesting.current)
            return;
        requesting.current = true;
        setFailure(undefined);
        try {
            setConfirming(await model.handBack(confirmed) === 'needs-confirmation');
        }
        catch (error) {
            setConfirming(false);
            setFailure(error instanceof Error ? error.message : String(error));
        }
        finally {
            requesting.current = false;
        }
    }, [model]);
    const request = useCallback(() => { void handBack(false); }, [handBack]);
    const confirm = useCallback(() => { void handBack(true); }, [handBack]);
    const cancel = useCallback(() => { setConfirming(false); }, []);
    return _jsxs(_Fragment, { children: [failure !== undefined && _jsx("p", { className: css.error, role: "alert", children: t('failed', { message: failure }) }), _jsx("div", { className: css.handBack, children: _jsx(Tooltip, { label: t('handBack.hint'), side: "bottom", delayMs: 500, portal: true, children: _jsx(Button, { variant: "outline", size: "sm", className: css.handBackAction, onClick: request, children: t('handBack.action') }) }) }), _jsx(Modal, { open: confirming, tone: "warning", title: t('handBack.confirmTitle'), description: t('handBack.confirmBody'), closeLabel: t('handBack.close'), onClose: cancel, footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", "data-modal-autofocus": true, onClick: cancel, children: t('handBack.cancel') }), _jsx(Button, { variant: "primary", onClick: confirm, children: t('handBack.action') })] }) })] });
}
//# sourceMappingURL=TerminalHandBack.js.map