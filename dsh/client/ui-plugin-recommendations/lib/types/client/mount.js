/** Register the official plugin card body and its localized copy over the catalog-text Remote. */
import { createElement, useSyncExternalStore } from 'react';
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { PluginCardBody } from './Card.js';
import { de, en, es, fr, ja, pt, ru, zh } from './locales.js';
/** Services the body needs; the shared card plugin provides `actionCards`. */
export const inject = ['slots', 'locale', 'connection', 'remote', 'remote:pluginRecommendations', 'actionCards'];
/** Register the copy for the plugin lifetime, and the card body while the Plugins page can open.
 * @param ctx - Client plugin context.
 */
export function apply(ctx) {
    // Catalog text by plugin name for this plugin lifetime: a revisited card renders it before its own lookup returns.
    const connection = ctx.get('connection');
    const catalog = createSnapshotStore({});
    ctx.effect(() => ctx.locale.register('pluginRecommendations', { en, zh, ja, es, fr, de, ru, pt }), 'plugin-recommendations: locale');
    const notice = createSnapshotStore(null);
    const subscribeNotice = (listener) => notice.subscribe(listener);
    const readNotice = () => notice.getSnapshot();
    let seq = 0;
    function FailureToast({ t }) {
        const current = useSyncExternalStore(subscribeNotice, readNotice);
        return current === null ? null : createElement(Toast, {
            key: current.seq, text: t(current.key), icon: createElement(IconWarningOutlineRegular), onDone: () => { notice.set(null); },
        });
    }
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'plugin-recommendations.failure', locale: 'pluginRecommendations',
    }, FailureToast));
    // The Plugins page provides its navigation only while the current Peer may use it; without a body the shared frame offers Not now alone.
    ctx.inject(['pluginNavigation'], (scope) => {
        const preview = (packageName) => {
            scope.pluginNavigation.openSection('connectors', `official:${packageName.slice('@deepseek-ai/dsh-'.length)}`);
        };
        const subscribe = (listener) => scope.slots.subscribe('plugins.section.detail', listener);
        const getPreview = () => scope.slots.entries('plugins.section.detail').some(entry => entry.options.key === 'connectors')
            ? preview : undefined;
        // Share one Cordis listener while cards are mounted. Each lookup still belongs to its Session and card.
        const refreshers = new Set();
        let unsubscribeReset;
        const services = {
            useConnectorPreview: () => useSyncExternalStore(subscribe, getPreview),
            catalog,
            connected: () => connection.state.getSnapshot() === 'connected',
            subscribeReset(listener) {
                refreshers.add(listener);
                if (refreshers.size === 1) {
                    unsubscribeReset = scope.on('connection/reset', () => {
                        for (const refresh of refreshers)
                            refresh();
                    });
                }
                return () => {
                    refreshers.delete(listener);
                    if (refreshers.size === 0)
                        unsubscribeReset();
                };
            },
            reportFailure: (key) => { notice.set({ seq: ++seq, key }); },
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