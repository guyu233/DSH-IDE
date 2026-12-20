import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Shared approval presentation; each caller retains its decision policy and answer channel. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Checkbox, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './ApprovalPanel.module.css';
import { ApprovalWarning } from "./ApprovalWarning.js";
/**
 * Render one decision with caller-owned actions and an optional remember toggle.
 * @param props Request identity, copy, actions and correlated detail.
 * @returns The shared approval card, reset for each request.
 */
export function ApprovalCard(props) {
    return _jsx(ApprovalFlow, { ...props }, props.requestKey);
}
function ApprovalFlow(props) {
    const { requestKey, title, description, subject, warning, allowLabel, canAnswer, onAllow, onReject, remember, rejectCountdown, t } = props;
    const detail = props.callId === undefined ? null : props.renderSlot('conversation.approval.detail', { callId: props.callId });
    const Portal = props.useDocumentPortal();
    const [answered, setAnswered] = useState(false);
    const [remembered, setRemembered] = useState(false);
    const waiting = useRef(false);
    const active = useRef(true);
    const composing = useRef(false);
    const compositionEnded = useRef(false);
    useEffect(() => {
        active.current = true;
        return () => { active.current = false; };
    }, []);
    const currentAllow = remembered && remember !== undefined ? remember.onAllow : onAllow;
    const currentReject = remembered && remember !== undefined ? remember.onReject : onReject;
    const answer = useCallback((send) => {
        if (waiting.current || !canAnswer())
            return;
        waiting.current = true;
        setAnswered(true);
        void send().catch(() => {
            if (!active.current || !canAnswer())
                return;
            waiting.current = false;
            setAnswered(false);
        });
    }, [canAnswer]);
    const keydown = (event) => {
        const element = event.target;
        if (event.defaultPrevented || !event.currentTarget.contains(document.activeElement)
            || element.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null)
            return;
        if (event.key !== 'Enter' && event.key !== 'Escape')
            return;
        if (event.key === 'Enter' && element.closest('button, a[href], [role="button"]') !== null)
            return;
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
            return;
        event.preventDefault();
        event.stopPropagation();
        // oxlint-disable-next-line typescript/no-deprecated -- IME 229 covers engines without isComposing.
        if (event.repeat || composing.current || compositionEnded.current || event.nativeEvent.isComposing || event.keyCode === 229)
            return;
        answer(event.key === 'Enter' ? currentAllow : currentReject);
    };
    const answerReject = useCallback(() => { answer(currentReject); }, [answer, currentReject]);
    const answerAllow = useCallback(() => { answer(currentAllow); }, [answer, currentAllow]);
    const clearCountdown = answered ? undefined : rejectCountdown?.onClear;
    let rejectLabel = t('reject');
    if (rejectCountdown !== undefined) {
        const seconds = Math.max(0, Math.ceil(rejectCountdown.remainingMs / 1000));
        rejectLabel = t('rejectCountdown', { seconds });
    }
    return (_jsx("div", { className: css.root, "data-approval-key": requestKey, "aria-busy": answered, onKeyDown: keydown, onKeyUpCapture: () => { compositionEnded.current = false; }, onCompositionStartCapture: () => { composing.current = true; }, onCompositionEndCapture: () => { composing.current = false; compositionEnded.current = true; }, children: _jsxs("div", { className: [css.card, subject !== undefined && css.withSubject, remember !== undefined && css.withRemember].filter(Boolean).join(' '), onMouseMove: clearCountdown, onFocusCapture: clearCountdown, onKeyDownCapture: clearCountdown, children: [_jsxs("div", { className: css.strip, children: [_jsx(StateDot, { state: answered ? 'ongoing' : 'warning' }), t('waiting')] }), _jsxs("div", { className: css.body, "data-approval-scroll": "", tabIndex: 0, role: "group", "aria-label": t('detail.aria'), children: [subject !== undefined && _jsxs("div", { className: css.subject, children: [subject.icon !== undefined && _jsx("img", { src: subject.icon, alt: "", width: 40, height: 40, draggable: false }), _jsx("strong", { children: subject.name })] }), _jsxs("div", { className: css.heading, children: [_jsx("div", { className: css.headline, children: title }), warning !== undefined && _jsx(ApprovalWarning, { warning: warning, Portal: Portal })] }), description !== undefined && _jsx("p", { className: css.description, children: description }), detail !== null && _jsx("div", { className: css.command, children: detail })] }), _jsxs("div", { className: css.actionRow, children: [remember !== undefined && (_jsx(Checkbox, { className: css.remember, checked: remembered, disabled: answered, label: subject === undefined ? t('rememberChoice') : t('rememberChoiceForApp'), onChange: setRemembered })), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "outline", className: css.reject, disabled: answered, onClick: answerReject, children: rejectLabel }), _jsx(Button, { variant: "primary", disabled: answered, onClick: answerAllow, children: allowLabel ?? t(remember === undefined ? 'allowOnce' : 'allow') })] })] })] }) }));
}
//# sourceMappingURL=ApprovalCard.js.map