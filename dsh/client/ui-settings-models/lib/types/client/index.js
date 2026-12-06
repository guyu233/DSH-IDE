import { ModelsSection } from "./ModelsSection.js";
import { DeepSeekOnboardingDialog } from "./DeepSeekOnboardingDialog.js";
import { WelcomeNotice } from "./WelcomeNotice.js";
import { WelcomeNoticeStore } from "./welcome-store.js";
import { ModelsSettingsStore } from "./store.js";
import { createModelsOperations } from "./operations.js";
import { createSettingsSchemaOperations } from "./schema-operations.js";
import { en, ja, es, fr, de, ru, pt, zh } from "./locales.js";
import { WELCOME_NOTICE_SETTINGS_NAMESPACE } from "../onboarding-copy.js";
/** Dictionary namespace owned by this plugin. */
const NS = 'settings.models';
/** Credential-onboarding choice while the Host sends none; the Host schema default. */
const ABSENT_CREDENTIAL_ONBOARDING = true;
/**
 * Refetch the page snapshot only after its first load: an unopened Models
 * page must not fetch on background invalidations.
 * @param controller - the page store.
 */
export function refreshIfLoaded(controller) {
    if (controller.store.getSnapshot().status === 'idle')
        return;
    void controller.load();
}
/**
 * Required services (cordis fiber inject). The target slot is declared by
 * ui-settings' apply, whose activation order relative to this one is NOT
 * constrained; registration depends on each slot through `slots.inject()`.
 */
export const inject = [
    'slots', 'locale', 'remote', 'remote.credentials', 'remote.llm', 'remote.settings', 'remote.models',
    'configForms', 'settingsSchema',
];
/**
 * Register the Models section once the `settings.section` declaration is on
 * the ledger, wire its store to the connection, and keep it fresh on every
 * pushed invalidation (settings, credentials, or provider topology).
 * @param ctx - client root context.
 * @param config - Host-synced credential-onboarding choice, followed live until the official-DeepSeek step mounts.
 */
export function apply(ctx, config) {
    const nativeShell = 'dshDesktop' in globalThis;
    // Whether the official-DeepSeek step opens on its own; the native shell owns its own onboarding.
    const automatic = {
        getSnapshot: () => !nativeShell && (config.credentialOnboarding.get() ?? ABSENT_CREDENTIAL_ONBOARDING),
        subscribe: listener => config.credentialOnboarding.subscribe(listener),
    };
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-settings-models: copy dictionaries');
    const schema = createSettingsSchemaOperations(ctx.settingsSchema);
    // Bound once here, where the Remote namespaces are declared in this plugin's
    // own `inject`; the cards receive callbacks and never a context.
    const operations = createModelsOperations(ctx);
    const controller = new ModelsSettingsStore(ctx, schema, ctx.configForms.describe());
    // Registration-time text (the nav label thunk) and the inject faces share
    // one bound translate; copy freshness rides the locale revision.
    const t = ctx.locale.bind(NS);
    const injected = () => ({
        controller,
        hooks: { snapshot: controller.store },
        operations,
        schema,
        t,
    });
    const deepSeekOnboardingInjected = () => ({
        track: (name, attributes) => ctx.get('productAnalytics')?.track(name, attributes),
        controller,
        hooks: { models: controller.store, automatic },
        operations,
        schema,
        t,
    });
    const welcomeController = new WelcomeNoticeStore(ctx.configForms.get(WELCOME_NOTICE_SETTINGS_NAMESPACE));
    const welcomeInjected = () => ({
        controller: welcomeController,
        hooks: { welcome: welcomeController.store },
        t,
    });
    // Pushed invalidations converge every open surface without polling. The
    // configForms injection makes ui-settings activate first, and remote
    // dispatch preserves listener order; its listener therefore starts the
    // mirror refresh before this store joins that refresh. The welcome notice
    // follows its settings scope, so it needs no subscription here.
    ctx.effect(() => {
        const refreshModels = () => { refreshIfLoaded(controller); };
        const disposers = [
            ctx.remote.$on('settings/document-updated', () => { refreshModels(); }),
            ctx.remote.$on('credentials/record-updated', refreshModels),
            ctx.remote.$on('credentials/reference-updated', refreshModels),
            ctx.remote.$on('llm/adapters-updated', refreshModels),
            ctx.on('connection/reset', refreshModels),
        ];
        return () => {
            welcomeController.dispose();
            for (const dispose of disposers)
                dispose();
        };
    }, 'ui-settings-models: pushed invalidations');
    ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'models',
        order: 10,
        label: () => t('nav'),
        inject: injected,
        children: {
            'settings.models.provider-card': { kind: 'keyed', scope: 'root' },
            'settings.models.footer': { kind: 'list', scope: 'root' },
        },
    }, ModelsSection));
    if (!nativeShell)
        ctx.slots.inject('settings.onboarding', () => ctx.slots.register({
            name: 'settings.onboarding',
            id: 'welcome-notice',
            order: -100,
            inject: welcomeInjected,
        }, WelcomeNotice));
    ctx.slots.inject('settings.onboarding', () => ctx.slots.register({
        name: 'settings.onboarding',
        id: 'deepseek-official',
        children: { 'settings.models.sign-in': { kind: 'single', scope: 'root' } },
        order: 0,
        inject: deepSeekOnboardingInjected,
    }, DeepSeekOnboardingDialog));
}
//# sourceMappingURL=index.js.map