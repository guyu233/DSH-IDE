import { CONTACT_CONFIG_GLOBAL } from "./contact-config.js";
import { Config } from "./config.js";
export { Config };
/**
 * Publish public questionnaire options before browser plugins activate.
 * @param ctx - Host context collecting page initialization data.
 * @param config - validated deployment options.
 */
export function apply(ctx, config) {
    ctx.inject(['settings'], (scope) => {
        scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber));
    });
    ctx.on('webserver/index-inject', (table) => {
        table.push({ kind: 'global', name: CONTACT_CONFIG_GLOBAL, value: {
                contactFormUrl: config.contactFormUrl, contactSource: config.contactSource,
            } });
    });
}
//# sourceMappingURL=index.js.map