import { jsx as _jsx } from "react/jsx-runtime";
import css from './AccountNotices.module.css';
/**
 * @param props - settings navigation and account state.
 * @returns the account notification extension, active only when signed in outside onboarding.
 */
export function AccountNotices({ openSettings, useAccount, renderSlot }) {
    const account = useAccount(state => state);
    const active = account.view?.status === 'credential-stored' && !account.desktopOnboardingVisible && !account.onboarding;
    return _jsx("div", { className: css.root, children: renderSlot('settings.launcher.notifications', {
            active, openAccount: () => { openSettings('account'); },
        }) });
}
//# sourceMappingURL=AccountNotices.js.map