import { isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ContactConfig, CONTACT_CONFIG_GLOBAL } from '../contact-config.js';
import { contactUrl } from './contact-url.js';
import { authorizeUrlWithTheme } from './authorize-url.js';
import { BrowserLogin } from './browser-login.js';
import { AccountOnboarding } from './AccountOnboarding.js';
import { AccountPlatformHost } from './AccountPlatformHost.js';
import { AccountMenu } from './AccountMenu.js';
import { AccountNotices } from './AccountNotices.js';
import { createPlatformPages } from './platform-pages.js';
import { AccountSection } from './AccountSection.js';
import { accountClientMetadata } from './client-metadata.js';
import { en, ja, es, fr, de, ru, pt, zh } from './locales.js';
import { AccountQuotaNotice } from './AccountQuotaNotice.js';
import { HeroGreeting } from './HeroGreeting.js';
import { DESKTOP_ONBOARDING_NAMESPACE } from '../onboarding-settings.js';
import { DesktopOnboardingController } from './onboarding-state.js';
import { DesktopOnboardingEntry } from './DesktopOnboardingEntry.js';
import { readOnboardingApiKeyPresence } from './onboarding-credentials.js';
import { refreshAfterReturn } from './account-refresh.js';
import { AccountAvatarLoader } from './account-avatar.js';
/** Services required by account settings; `uiResponsive` owns the desktop introduction's `useMediaQuery` prop. */
export const inject = [
    'slots', 'locale', 'remote', 'remote:account', 'remote:models', 'theme', 'configForms', 'remoteAccess', 'uiResponsive',
];
/** Register account UI in Desktop and plain Web clients. @param ctx - client plugin context. */
export function apply(ctx) {
    const desktop = 'dshDesktop' in globalThis;
    // DSH-IDE: the workbench turns `about:blank` window.open into a blank auxiliary window and
    // delegates http(s) window.open(url, '_blank', 'noopener,noreferrer') to the OS browser.
    const ideShell = isDshIdeShell();
    ctx.effect(() => ctx.locale.register('settings.account', { en, zh, ja, es, fr, de, ru, pt }), 'account: dictionaries');
    const t = ctx.locale.bind('settings.account');
    const page = globalThis;
    const config = ContactConfig(page[CONTACT_CONFIG_GLOBAL] ?? {});
    let snapshot = {
        view: undefined, details: undefined, avatar: undefined, failed: false, loginVisible: false, desktopOnboardingVisible: desktop,
    };
    // Desktop main opens the authorization page natively; a plain browser opens it in a tab it owns.
    const browser = new BrowserLogin(url => authorizeUrlWithTheme(url, ctx.theme.getTheme().active.colorScheme), ideShell);
    ctx.effect(() => () => { browser.dispose(); }, 'account: pending browser window');
    const listeners = new Set();
    const publish = (value) => { snapshot = value; for (const listener of listeners)
        listener(); };
    const avatar = new AccountAvatarLoader((value) => { publish({ ...snapshot, avatar: value }); });
    ctx.effect(() => () => { avatar.dispose(); }, 'account: profile picture lifetime');
    /** @param locale - requested language. @returns client metadata with the current timezone. */
    const client = (locale) => accountClientMetadata(locale, process.env.DSH_CLIENT_VERSION);
    ctx.provide('accountUi', { getSnapshot: () => snapshot, clientMetadata: client });
    let revision = 0;
    let refreshing;
    const refresh = () => {
        if (snapshot.view?.status !== 'credential-stored')
            return Promise.resolve();
        if (refreshing !== undefined)
            return refreshing;
        const generation = revision;
        const read = async (field, query) => {
            let value;
            try {
                value = await query();
            }
            catch {
                value = { status: 'failed' };
            }
            if (value?.status === 'failed')
                console.error('[deepseek-account] account read failed', { field });
            if (generation === revision && value !== null)
                publish({ ...snapshot, details: { ...snapshot.details, [field]: value } });
        };
        const request = Promise.all([
            read('profile', async () => {
                const result = await ctx.remote.account.getProfile(client(ctx.locale.getSnapshot().active));
                if (!result.ok)
                    throw new Error('account profile failed');
                if (generation === revision && result.value?.status === 'ready')
                    avatar.setUrl(result.value.value.avatarUrl);
                return result.value;
            }),
            read('balance', async () => {
                const result = await ctx.remote.account.getBalance(client(ctx.locale.getSnapshot().active));
                if (!result.ok)
                    throw new Error('account balance failed');
                return result.value;
            }),
        ]).then(() => undefined);
        refreshing = request;
        void request.finally(() => { if (refreshing === request)
            refreshing = undefined; });
        return request;
    };
    ctx.effect(() => () => { revision++; }, 'account: details request lifetime');
    // The account stream, and the reads it starts, follow access to this host's account state.
    ctx.remoteAccess.whenAccess('account/watch', function* () {
        const stream = ctx.remote.$stream({
            name: 'account', open: signal => ctx.remote.account.watch(signal), ended: () => new Error('account stream ended'),
            carrierFailed: () => {
                publish({ ...snapshot, failed: true });
                ctx.emit('account-ui/change', snapshot, true);
            },
        });
        let accountGeneration = 0;
        // Read across closures: the disposer ends this grant while the frame loop awaits.
        const grant = { ended: false };
        // Revocation clears shared account state before another access grant can start.
        yield () => {
            grant.ended = true;
            revision++;
            refreshing = undefined;
            avatar.reset();
            browser.dispose();
            const { loginFailed: _loginFailed, ...current } = snapshot;
            publish({ ...current, view: undefined, details: undefined, avatar: undefined, failed: false, loginVisible: false });
            ctx.emit('account-ui/change', snapshot, true);
            return stream.dispose();
        };
        void (async () => {
            for await (const frame of stream) {
                // A frame the stream delivered before the revocation is not this grant's to apply.
                if (grant.ended)
                    return;
                const credentialsChanged = frame.value.type === 'credentials-changed';
                const view = frame.value.state;
                const generationChanged = frame.generation !== accountGeneration;
                const reset = credentialsChanged || generationChanged || snapshot.view?.status !== view.status || snapshot.failed;
                accountGeneration = frame.generation;
                revision++;
                refreshing = undefined;
                avatar.reset();
                const initialize = view.status === 'credential-stored' && view.attempt?.phase === 'succeeded'
                    && snapshot.view?.attempt?.phase !== 'succeeded';
                publish({ ...snapshot, view, details: undefined, avatar: undefined, failed: false });
                browser.update(view);
                frame.accept();
                ctx.emit('account-ui/change', snapshot, reset);
                if (initialize)
                    void (async () => {
                        try {
                            const initialized = await ctx.remote.models.initializeDefaultModel();
                            if (!initialized.ok)
                                console.error('[deepseek-account] default model initialization failed', { reason: 'refused' });
                        }
                        catch (_error) {
                            console.error('[deepseek-account] default model initialization failed', { reason: 'disconnected' });
                        }
                    })();
                void refresh();
            }
        })().catch(() => {
            if (!grant.ended) {
                publish({ ...snapshot, failed: true });
                ctx.emit('account-ui/change', snapshot, true);
            }
        });
    });
    const nativePlatform = globalThis.dshPlatform;
    // One request channel for the single native Platform view. It always exists
    // so every entry can observe whether a page is showing; only a native bridge
    // lets an entry request one.
    const platformPages = createPlatformPages();
    ctx.effect(() => () => { platformPages.dispose(); }, 'account: platform page request');
    // Extensions share explicit refreshes; profile and wallet reads remain coalesced.
    const refreshAccount = async () => {
        avatar.retry();
        await Promise.all([refresh(), ctx.parallel('account-ui/refresh')]);
    };
    /**
     * Narrow the shared channel to one surface's post-return read: only a viewer
     * returning from top-up re-reads, so a superseded page or a plugin teardown
     * never triggers account work.
     * @param reRead - that surface's read after a returned top-up page.
     * @returns the opener that surface injects.
     */
    const platformPageOpener = (reRead) => (page, onClose) => platformPages.open(page, (reason) => {
        onClose(reason);
        if (reason === 'returned' && page === 'top-up')
            void refreshAfterReturn(refreshing, reRead);
    });
    const operations = {
        avatarFailed: (value) => { avatar.failed(value); },
        subscribeSessionExpired: listener => ctx.remote.$on('deepseek-account/session-expired', listener),
        subscribeModelSignInRequired: listener => ctx.remote.$on('deepseek-account/model-sign-in-required', listener),
        ...nativePlatform === undefined ? {} : { openPlatformPage: platformPageOpener(refreshAccount) },
        refreshAccount,
        contactUs() {
            // Sample the account, build and environment before awaiting native information, so
            // a profile the read outlasts cannot replace the UID this click reported.
            const profile = snapshot.details?.profile;
            const context = {
                uid: profile?.status === 'ready' ? profile.value.id : null,
                version: process.env.DSH_CLIENT_VERSION,
                width: window.screen.width, height: window.screen.height, pixelRatio: window.devicePixelRatio,
            };
            const openForm = (deviceInfo) => {
                window.open(contactUrl(config, { ...context, deviceInfo }), '_blank', 'noopener,noreferrer');
            };
            const readDeviceInfo = globalThis.dshDesktop?.deviceInfo;
            if (readDeviceInfo === undefined) {
                // A plain browser, or a Desktop bridge without the optional reader, reports the renderer user agent.
                openForm(navigator.userAgent);
                return;
            }
            void (async () => {
                let deviceInfo = '';
                try {
                    deviceInfo = await readDeviceInfo();
                }
                catch (_error) {
                    // Native information is optional; the questionnaire opens without it.
                }
                openForm(deviceInfo);
            })();
        },
        showLogin(visible) { publish({ ...snapshot, loginVisible: visible }); },
        setOnboarding(active) { publish({ ...snapshot, onboarding: active }); },
        hooks: {
            account: {
                getSnapshot: () => snapshot,
                subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
            },
        },
        async start() {
            publish({ ...snapshot, loginVisible: true, loginFailed: false });
            const transport = globalThis.__DSH_TRANSPORT__;
            const request = async () => {
                // The Host accepts only a loopback HTTP origin as callbackOrigin (loginOrigin). A browser served by
                // the Host has streamBaseUrl on that origin; the DSH-IDE workbench page is vscode-file://, so the
                // stream origin is the only valid loopback callback origin there.
                const callbackOrigin = transport?.streamBaseUrl !== undefined
                    ? new URL(transport.streamBaseUrl).origin
                    : window.location.origin;
                const result = await ctx.remote.account.startSignIn(client(ctx.locale.getSnapshot().active), callbackOrigin, desktop ? 'desktop' : 'web');
                if (!result.ok)
                    throw new Error('account start failed');
                return result.value;
            };
            try {
                if (desktop && !ideShell)
                    await request();
                else
                    await browser.start(request, () => snapshot.view);
            }
            catch (error) {
                publish({ ...snapshot, loginFailed: true });
                throw error;
            }
        },
        async cancel(id) { const result = await ctx.remote.account.cancelSignIn(id); if (!result.ok)
            throw new Error('account cancel failed'); },
        async hasRunningAccountTasks() {
            const result = await ctx.remote.account.hasRunningAccountTasks();
            if (!result.ok)
                throw new Error('account task query failed');
            return result.value;
        },
        async signOut() {
            const result = await ctx.remote.account.signOut(client(ctx.locale.getSnapshot().active));
            if (result.ok)
                return;
            throw result.error;
        },
    };
    if (desktop) {
        const controller = new DesktopOnboardingController(ctx.configForms.get(DESKTOP_ONBOARDING_NAMESPACE), ctx.configForms.get('ui-chat'), enabled => ctx.configForms.developerTools.setEnabled(enabled), operations.hooks.account, readOnboardingApiKeyPresence, ctx.configForms.describe());
        ctx.effect(() => () => { controller.dispose(); }, 'account: desktop onboarding lifetime');
        ctx.effect(() => {
            const refreshCredentials = () => { controller.invalidateCredentials(); };
            const disposers = [
                ctx.remote.$on('credentials/reference-updated', refreshCredentials),
                ctx.remote.$on('llm/adapters-updated', refreshCredentials),
                ctx.configForms.describe().subscribe(refreshCredentials),
            ];
            return () => { for (const dispose of disposers)
                dispose(); };
        }, 'account: desktop credential readiness');
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
            name: 'shell.overlay', id: 'desktop-onboarding', locale: 'settings.account',
            inject: () => ({
                hooks: { account: operations.hooks.account, onboarding: controller.state },
                setVisible: (visible) => {
                    if (snapshot.desktopOnboardingVisible !== visible)
                        publish({ ...snapshot, desktopOnboardingVisible: visible });
                },
                // Onboarding's recharge return re-reads profile and balance only.
                ...nativePlatform === undefined ? {} : { openPlatformPage: platformPageOpener(refresh) },
                update: (change) => controller.update(change),
                complete: (reason) => controller.complete(reason),
                retry: () => controller.retry(),
                track: (name, attributes) => ctx.get('productAnalytics')?.track(name, attributes),
            }),
        }, DesktopOnboardingEntry));
    }
    ctx.remoteAccess.whenAccess('account/watch', () => ctx.slots.inject('settings.models.sign-in', () => ctx.slots.register({
        name: 'settings.models.sign-in', locale: 'settings.account', inject: () => operations,
    }, AccountOnboarding)));
    ctx.remoteAccess.whenAccess('account/watch', () => ctx.slots.inject('shell.quota-notice', () => ctx.slots.register({
        name: 'shell.quota-notice', locale: 'settings.account',
        select: owner => owner.code === 'ACCOUNT_QUOTA' ? owner : null,
        inject: () => ({
            hooks: { account: operations.hooks.account, platformPage: platformPages },
            ...nativePlatform === undefined ? {} : { openPlatformPage: platformPageOpener(refreshAccount) },
        }),
    }, AccountQuotaNotice)));
    ctx.remoteAccess.whenAccess('account/watch', () => ctx.slots.inject('conversation.hero.headline', () => ctx.slots.register({
        name: 'conversation.hero.headline', id: 'account-greeting', locale: 'settings.account',
        inject: () => ({ hooks: { account: operations.hooks.account } }),
    }, HeroGreeting)));
    if (nativePlatform !== undefined) {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
            name: 'shell.overlay', id: 'account.platform-page', locale: 'settings.account',
            inject: () => ({
                platform: nativePlatform, hooks: { page: platformPages },
                closePage: platformPages.close,
            }),
        }, AccountPlatformHost));
    }
    ctx.remoteAccess.whenAccess('account/watch', () => ctx.slots.inject('settings.launcher', () => ctx.slots.register({
        name: 'settings.launcher', locale: 'settings.account', inject: () => operations,
    }, AccountMenu)));
    ctx.remoteAccess.whenAccess('account/watch', () => {
        const withdraw = ctx.reflect.provide('accountSignIn', { open: () => {
                void operations.start().catch((_shownInDialog) => {
                    // start() already published loginFailed, which the sign-in dialog renders for this attempt.
                });
            } });
        return () => { void withdraw(); };
    });
    ctx.remoteAccess.whenAccess('account/watch', () => ctx.slots.inject('settings.notice', () => ctx.slots.register({
        name: 'settings.notice', inject: () => operations,
        children: { 'settings.launcher.notifications': { kind: 'single', scope: 'root' } },
    }, AccountNotices)));
    ctx.remoteAccess.whenAccess('account/watch', () => ctx.slots.inject('settings.section', () => {
        let unregister;
        const update = () => {
            if (snapshot.view?.status === 'credential-stored') {
                unregister ??= ctx.slots.register({
                    name: 'settings.section', id: 'account', order: -10, label: () => t('nav'),
                    locale: 'settings.account', inject: () => operations,
                }, AccountSection);
            }
            else {
                unregister?.();
                unregister = undefined;
            }
        };
        listeners.add(update);
        update();
        return () => { listeners.delete(update); unregister?.(); };
    }));
}
//# sourceMappingURL=index.js.map