import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { hasOnboardingCredit } from "./onboarding-balance.js";
import { OnboardingSurface } from "./OnboardingSurface.js";
import { OnboardingWelcomeStep } from "./OnboardingWelcomeStep.js";
import { OnboardingCreditStep } from "./OnboardingCreditStep.js";
import { OnboardingPurposeStep } from "./OnboardingPurposeStep.js";
import { OnboardingProcessStep } from "./OnboardingProcessStep.js";
import { OnboardingConfirmation } from "./OnboardingConfirmation.js";
import backIcon from './assets/onboarding-back.svg';
import css from './DesktopOnboarding.module.css';
const onboardingPages = {
    welcome: 'onboarding_welcome',
    credit: 'onboarding_recharge',
    purpose: 'onboarding_use_case',
    process: 'onboarding_process',
    done: undefined,
};
/**
 * @param props - durable choices, account state, localized copy and the shared recharge page channel.
 * @returns the active first-run page.
 */
export function DesktopOnboarding({ state, account, openPlatformPage, update, complete, retry, t, locale, colorScheme, track, exiting = false, reducedMotion, }) {
    const [dialog, setDialog] = useState(null);
    const heading = useRef(null);
    const page = useRef(null);
    // The one shared native host owns the recharge page; this flow holds only its
    // own request, released when the flow unmounts.
    const releaseRecharge = useRef(undefined);
    useEffect(() => () => { releaseRecharge.current?.(); releaseRecharge.current = undefined; }, []);
    const progress = state.progress;
    const targetStep = progress.step;
    const [step, setStep] = useState(targetStep);
    const busy = state.status === 'loading' || state.status === 'saving' || exiting || step !== targetStep;
    useEffect(() => {
        if (step === targetStep)
            return;
        const element = page.current;
        if (!state.visible || element?.animate === undefined || reducedMotion) {
            setStep(targetStep);
            return;
        }
        const animation = element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 40, fill: 'forwards', easing: 'ease-out' });
        void animation.finished.then(() => { setStep(targetStep); }, (_error) => {
            // A newer step or unmount cancels this visual transition.
        });
        return () => { animation.cancel(); };
    }, [targetStep, step, state.visible]);
    useEffect(() => { heading.current?.focus(); }, [step]);
    const pageName = onboardingPages[step];
    const shownPage = useRef(null);
    useEffect(() => {
        if (!state.visible || pageName === undefined || exiting) {
            shownPage.current = null;
            return;
        }
        if (state.status === 'loading')
            return;
        if (shownPage.current === pageName)
            return;
        shownPage.current = pageName;
        track?.('onboarding_page_view', { page_name: pageName });
    }, [state.visible, state.status, step, pageName, exiting, track]);
    const shownPopup = useRef(null);
    useEffect(() => {
        if (dialog === null || !state.visible || state.status === 'loading' || step === 'done') {
            shownPopup.current = null;
            return;
        }
        if (shownPopup.current === dialog)
            return;
        shownPopup.current = dialog;
        track?.('onboarding_popup_view', { popup_name: dialog === 'skip' ? 'skip_setting' : 'skip_charge' });
    }, [dialog, track, state.visible, state.status, step]);
    // Handlers are memoized above the early returns their hooks must precede, so each one
    // re-checks the state an early return would have narrowed.
    const go = useCallback((next) => { void update({ step: next }); }, [update]);
    const canRecharge = openPlatformPage !== undefined;
    const recharge = useCallback(() => {
        setDialog(null);
        releaseRecharge.current?.();
        // Every control that reaches this is disabled without the callback.
        releaseRecharge.current = openPlatformPage?.('top-up', () => { releaseRecharge.current = undefined; });
    }, [openPlatformPage]);
    const popupClick = useCallback((button_name) => {
        track?.('onboarding_popup_click', { popup_name: dialog === 'skip' ? 'skip_setting' : 'skip_charge', button_name });
    }, [dialog, track]);
    const onPurposeSelect = useCallback((purpose) => { void update({ purpose }); }, [update]);
    const onProcessSelect = useCallback((process) => { void update({ process }); }, [update]);
    const onRetry = useCallback(() => { void retry(); }, [retry]);
    const popupClose = useCallback(() => { popupClick('close'); setDialog(null); }, [popupClick]);
    const popupContinueSetup = useCallback(() => { popupClick('setting'); setDialog(null); }, [popupClick]);
    const popupContinue = useCallback(() => {
        popupClick('know');
        setDialog(null);
        go('purpose');
    }, [go, popupClick]);
    const popupRecharge = useCallback(() => { popupClick('charge'); recharge(); }, [popupClick, recharge]);
    const popupSkip = useCallback(() => {
        popupClick(dialog === 'skip' ? 'enter' : 'know');
        void complete('skipped').then(() => { setDialog(null); });
    }, [complete, dialog, popupClick]);
    const click = useCallback((button_name) => {
        /* v8 ignore next -- every control that reports a page click renders only once the page has its name */
        if (pageName === undefined)
            return;
        const selected_content = step === 'purpose' && progress.purpose !== null ? { office: 'office', development: 'code', both: 'code_office' }[progress.purpose]
            : step === 'process' && progress.process !== null ? { compact: 'focus_result', standard: 'key_detail', detailed: 'full_process' }[progress.process] : undefined;
        track?.('onboarding_page_click', { page_name: pageName, button_name, ...selected_content === undefined ? {} : { selected_content } });
    }, [pageName, progress.process, progress.purpose, step, track]);
    const later = useCallback(() => {
        const balance = account.details?.balance;
        if (balance?.status === 'ready' && !hasOnboardingCredit(balance))
            setDialog('credit');
        else
            go('purpose');
    }, [account.details?.balance, go]);
    const purposeNext = useCallback(() => {
        if (progress.purpose === 'office')
            void complete('completed');
        else
            go('process');
    }, [complete, go, progress.purpose]);
    const startOnboarding = useCallback(() => { click('next'); go('credit'); }, [click, go]);
    const continueFromCredit = useCallback(() => { click('continue'); go('purpose'); }, [click, go]);
    const rechargeCredit = useCallback(() => { click('charge'); recharge(); }, [click, recharge]);
    const laterCredit = useCallback(() => { click('later'); later(); }, [click, later]);
    const continueFromPurpose = useCallback(() => { click('next'); purposeNext(); }, [click, purposeNext]);
    const finishFromProcess = useCallback(() => { click('next'); void complete('completed'); }, [click, complete]);
    if (state.visible && state.status === 'loading')
        return _jsx(OnboardingSurface, { children: _jsx("div", { className: css.loading, role: "status", children: t('onboardingLoading') }) });
    if (!state.visible || pageName === undefined)
        return null;
    return _jsxs(_Fragment, { children: [_jsx(OnboardingSurface, { exiting: exiting, children: _jsxs("section", { ref: page, className: `${css.page} ${dialog !== null ? css.blurred : ''}`, "data-desktop-onboarding": step, lang: locale, "aria-labelledby": "desktop-onboarding-title", "aria-busy": busy, children: [step === 'welcome' && _jsx(OnboardingWelcomeStep, { t: t, locale: locale, colorScheme: colorScheme, heading: heading, busy: busy, onStart: startOnboarding }), step === 'credit' && _jsx(OnboardingCreditStep, { t: t, locale: locale, colorScheme: colorScheme, heading: heading, busy: busy, funded: state.creditFunded, canRecharge: canRecharge, onContinue: continueFromCredit, onRecharge: rechargeCredit, onLater: laterCredit }), step === 'purpose' && _jsx(OnboardingPurposeStep, { t: t, heading: heading, busy: busy, purpose: progress.purpose, onSelect: onPurposeSelect, onContinue: continueFromPurpose }), step === 'process' && _jsx(OnboardingProcessStep, { t: t, heading: heading, busy: busy, process: progress.process, onSelect: onProcessSelect, onComplete: finishFromProcess }), state.error !== null && _jsxs("div", { className: css.status, role: "alert", children: [t('onboardingSaveFailed'), _jsx(Button, { disabled: busy, onClick: onRetry, children: t('onboardingRetry') })] }), step !== 'welcome' && _jsxs("footer", { className: css.navigation, children: [_jsxs("button", { type: "button", disabled: busy, onClick: () => { click('back'); go(step === 'credit' ? 'welcome' : step === 'purpose' ? 'credit' : 'purpose'); }, children: [_jsx("span", { className: css.backIcon, style: { maskImage: `url(${backIcon})` }, "aria-hidden": "true" }), t('onboardingBack')] }), _jsx("button", { type: "button", disabled: busy, onClick: () => { click('skip'); setDialog(step === 'credit' ? 'credit-skip' : 'skip'); }, children: t('onboardingSkip') })] })] }, step) }), dialog !== null && _jsx(OnboardingConfirmation, { kind: dialog, t: t, busy: busy, canRecharge: canRecharge, onClose: popupClose, onContinueSetup: popupContinueSetup, onContinue: popupContinue, onRecharge: popupRecharge, onSkip: popupSkip })] });
}
//# sourceMappingURL=DesktopOnboarding.js.map