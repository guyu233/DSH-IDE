import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Sidebar account launcher and locally authoritative sign-out action. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Toast, Menu, IconEllipsisOutlineMedium, IconPaperPlaneOutlineRegular, IconSettingsOutlineRegular, IconUserOutlineRegular, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { SignOutDialog } from "./SignOutDialog.js";
import { SignInDialog } from "./SignInDialog.js";
import { LogoutIcon } from "./LogoutIcon.js";
import { AccountAvatar } from "./AccountAvatar.js";
import css from './AccountMenu.module.css';
/** The signed-in label stays empty while the profile loads.
 * @param props - sidebar geometry, settings navigation and account operations.
 * @returns account menu launcher.
 */
export function AccountMenu({ subscribeSessionExpired, subscribeModelSignInRequired, wide, settingsShortcut, openSettings, openOnboarding, settingsOpen, useAccount, useTheme, signOut, hasRunningAccountTasks, refreshAccount, contactUs, showLogin, start, cancel, avatarFailed, t, }) {
    // The launcher outlives the panel, so a false-to-true edge is one Settings entry:
    // re-renders, section switches and tab switches inside one open must not read again.
    const settingsWasOpen = useRef(false);
    useEffect(() => {
        if (settingsOpen && !settingsWasOpen.current)
            void refreshAccount();
        settingsWasOpen.current = settingsOpen;
    }, [refreshAccount, settingsOpen]);
    const account = useAccount(state => state);
    const colorScheme = useTheme(snapshot => snapshot.active.colorScheme);
    const signedIn = account.view?.status === 'credential-stored';
    const [signInNotice, setSignInNotice] = useState(0);
    useEffect(() => subscribeModelSignInRequired?.(() => { setSignInNotice(value => value + 1); }), [subscribeModelSignInRequired]);
    const [expiryNotice, setExpiryNotice] = useState(false);
    useEffect(() => subscribeSessionExpired?.(() => { setExpiryNotice(true); }), [subscribeSessionExpired]);
    const profile = account.details?.profile;
    const label = profile === undefined ? null : profile.status === 'ready'
        ? profile.value.name ?? profile.value.contact ?? t('signedIn') : t('signedIn');
    const [open, setOpen] = useState(false);
    const trigger = useRef(null);
    const [busy, setBusy] = useState(false);
    const [signOutImpact, setSignOutImpact] = useState();
    const requestSignOut = useCallback(async () => {
        setBusy(true);
        try {
            setSignOutImpact(await hasRunningAccountTasks());
            setOpen(false);
        }
        catch (_error) {
            setSignOutImpact('unknown');
            setOpen(false);
        }
        finally {
            setBusy(false);
        }
    }, [hasRunningAccountTasks]);
    // The plugin's start publishes `loginFailed` before it rejects, so the dialog owns the report.
    const beginSignIn = useCallback(() => { setOpen(false); void start().catch(() => undefined); }, [start]);
    const closeMenu = useCallback(() => { setOpen(false); }, []);
    const selectMenuItem = useCallback((id) => {
        if (id === 'settings') {
            setOpen(false);
            trigger.current?.focus();
            openSettings();
        }
        else if (id === 'contact') {
            setOpen(false);
            contactUs();
        }
        else if (id === 'signin')
            beginSignIn();
        else
            void requestSignOut();
    }, [beginSignIn, contactUs, openSettings, requestSignOut]);
    const dismissSignInNotice = useCallback(() => { setSignInNotice(0); }, []);
    const dismissExpiryNotice = useCallback(() => { setExpiryNotice(false); }, []);
    const closeSignIn = useCallback(() => { showLogin(false); }, [showLogin]);
    const signInWithApiKey = useCallback(() => { showLogin(false); openOnboarding('deepseek-official'); }, [openOnboarding, showLogin]);
    const closeSignOut = useCallback(() => { setSignOutImpact(undefined); }, []);
    return _jsxs("div", { className: css.root, "data-inset": signedIn && wide, children: [signInNotice > 0 && _jsx(Toast, { text: t('modelSignInRequired'), onDone: dismissSignInNotice }, signInNotice), expiryNotice && _jsx(Toast, { text: t('sessionExpired'), onDone: dismissExpiryNotice }), _jsx(Menu, { open: open, side: "top", portal: true, autoFocus: true, className: css.anchor, listClassName: signedIn ? undefined : css.signedOutMenu, anchor: _jsxs("button", { ref: trigger, type: "button", className: css.trigger, "data-collapsed": !wide, "data-signed-out": !signedIn, "aria-label": t('menu'), "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(value => !value); }, children: [signedIn
                            ? _jsx("span", { className: css.avatar, "data-avatar-status": account.avatar?.status, children: _jsx(AccountAvatar, { avatar: account.avatar, avatarFailed: avatarFailed }) })
                            : _jsx(IconEllipsisOutlineMedium, { size: 14 }), wide && _jsx("span", { className: css.label, children: signedIn ? label : t('more') })] }), items: [
                    { id: 'settings', label: t('settings'), icon: _jsx(IconSettingsOutlineRegular, { size: 14 }),
                        ...(settingsShortcut === undefined ? {} : { shortcut: settingsShortcut }) },
                    { id: 'contact', label: t('contactUs'), icon: _jsx(IconPaperPlaneOutlineRegular, { size: 14 }) },
                    ...(signedIn ? [{ id: 'signout', label: t('signOut'), icon: _jsx(LogoutIcon, {}), disabled: busy }]
                        : [{ id: 'signin', label: t('signIn'), icon: _jsx(IconUserOutlineRegular, { size: 14 }) }]),
                ], onClose: closeMenu, onSelect: selectMenuItem }), account.loginVisible && !account.onboarding && _jsx(SignInDialog, { account: account, colorScheme: colorScheme, start: start, cancel: cancel, t: t, close: closeSignIn, useApiKey: signInWithApiKey }), signedIn && signOutImpact !== undefined && _jsx(SignOutDialog, { running: signOutImpact, signOut: signOut, close: closeSignOut, t: t })] });
}
//# sourceMappingURL=AccountMenu.js.map