/** Loaded Office previews and native-rendering outcomes survive body remounts until reload or tab closure. */
import { defineStore } from '@deepseek-ai/dsh-client-store';
/**
 * Retain Office contents across body remounts within a Session.
 * @returns the tab-content store declaration.
 */
export function createOfficeStore() {
    return defineStore({
        init: () => ({ byTab: {}, nativeUnavailable: {} }),
        actions: {
            /** @param state - draft. @param tab - owning tab. @param revision - new content revision. */
            loading(state, tab, revision) { state.byTab[tab] = { revision }; },
            /** @param state - draft. @param tab - owning tab. @param revision - completed revision. @param file - borrowed fallback bytes. */
            complete(state, tab, revision, file) {
                state.byTab[tab] = { revision, file };
            },
            /** @param state - draft. @param tab - owning tab. @param revision - failed revision. @param failure - displayable failure. */
            failed(state, tab, revision, failure) {
                state.byTab[tab] = { revision, failure };
            },
            /**
             * Content revisions only increase within a tab, so a report from a superseded revision cannot replace a newer one.
             * @param state - draft. @param tab - owning tab. @param revision - content revision whose native rendering failed.
             */
            nativeUnavailable(state, tab, revision) {
                const recorded = state.nativeUnavailable[tab];
                if (recorded === undefined || recorded < revision)
                    state.nativeUnavailable[tab] = revision;
            },
            /** @param state - draft. @param tab - closed tab. */
            forget(state, tab) {
                const { [tab]: _closed, ...remaining } = state.byTab;
                const { [tab]: _native, ...native } = state.nativeUnavailable;
                state.byTab = remaining;
                state.nativeUnavailable = native;
            },
        },
    });
}
//# sourceMappingURL=store.js.map