/** Register the official plugin card body and its localized copy over the catalog-text Remote. */
import { createElement } from 'react';
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { PluginCardBody } from "./Card.js";
import { de, en, es, fr, ja, pt, ru, zh } from "./locales.js";
/** Services the body needs; the shared card plugin provides `actionCards`. */
export const inject = ['locale', 'remote', 'remote.pluginRecommendations', 'actionCards'];
/** Register the copy for the plugin lifetime, and the card body while the Plugins page can open.
 * @param ctx - Client plugin context.
 */
export function apply(ctx) {
    // Catalog text by plugin name for this plugin lifetime: a revisited card renders it before its own lookup returns.
    const catalog = createSnapshotStore({});
    ctx.effect(() => ctx.locale.register('pluginRecommendations', { en, zh, ja, es, fr, de, ru, pt }), 'plugin-recommendations: locale');
    // The Plugins page provides its navigation only while the current Peer may use it; without a body the shared frame offers Not now alone.
    ctx.inject(['pluginNavigation'], (scope) => {
        const services = {
            catalog,
            describe: async (sessionId, cardId) => {
                const result = await scope.remote.pluginRecommendations.describe(sessionId, cardId);
                return result.ok ? result.value : undefined;
            },
            openDetails: (packageName) => { scope.pluginNavigation.openBundle(packageName); },
            resolveText: text => scope.locale.resolveText(text),
        };
        scope.effect(() => scope.actionCards.register({
            action: 'enable_official_plugin', locale: 'pluginRecommendations',
            Body: props => createElement(PluginCardBody, { ...props, ...services }),
        }), 'plugin-recommendations: card body');
    });
}
//# sourceMappingURL=mount.js.map