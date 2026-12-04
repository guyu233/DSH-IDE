/**
 * Page media-query answers and the device class, published to every Slot scope.
 * @module @deepseek-ai/dsh-client-ui-responsive/client
 */
import { Service } from '@deepseek-ai/cordis';
import { isMobileDevice } from '@deepseek-ai/dsh-client-ui-primitives/client';
/** Publishes `useMediaQuery` and `useMobile` to every Slot scope for the lifetime of the `uiResponsive` service. */
export default class UiResponsiveService extends Service {
    /** Root standard props are published through the Slot registry. */
    static inject = ['slots'];
    /** @param ctx - plugin-owned Client context. */
    constructor(ctx) {
        super(ctx, 'uiResponsive');
        // One source per query string for the service lifetime, so components reading the same query share one list.
        const sources = new Map();
        const mediaQuery = (query) => {
            let source = sources.get(query);
            if (source === undefined) {
                const list = window.matchMedia(query);
                source = {
                    getSnapshot: () => list.matches,
                    subscribe: (listener) => {
                        list.addEventListener('change', listener);
                        return () => { list.removeEventListener('change', listener); };
                    },
                };
                sources.set(query, source);
            }
            return source;
        };
        const mobile = isMobileDevice();
        ctx.slots.provideRoot({
            keyedHooks: { mediaQuery },
            props: { useMobile: () => mobile },
        });
    }
}
//# sourceMappingURL=index.js.map