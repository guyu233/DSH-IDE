import { UploadPreference } from "./upload-preference.js";
import { UploadRow, UploadToast } from "./UploadRow.js";
import { en, ja, es, fr, de, ru, pt, zh } from "./locales.js";
/** Services used by the browser companion. */
export const inject = ['slots', 'locale', 'configForms'];
/**
 * Register the preference while its Host configuration is available.
 * @param ctx - browser plugin context.
 */
export function apply(ctx) {
    const locale = 'settings.sessionLog';
    const namespace = 'session-log-deepseek';
    ctx.effect(() => ctx.locale.register(locale, { en, zh, ja, es, fr, de, ru, pt }));
    const form = ctx.configForms.get(namespace);
    const preference = new UploadPreference(form);
    const face = () => ({
        hooks: { upload: form, mutation: preference.state },
        setEnabled: enabled => preference.setEnabled(enabled),
        dismiss: () => { preference.dismiss(); },
    });
    ctx.effect(() => ctx.configForms.whileServed([namespace], () => ctx.slots.inject('settings.general.group.data.item', () => ctx.slots.register({ name: 'settings.general.group.data.item', id: namespace, order: 90, locale, inject: face }, UploadRow))));
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'session-log-upload-toast', locale, inject: face,
    }, UploadToast));
}
//# sourceMappingURL=index.js.map