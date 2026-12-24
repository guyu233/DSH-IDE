/**
 * Plugins publish localized blockers into the Session's composer store. Disabling input is only a visual
 * cue. The Host must still reject unroutable prompts.
 * @see [Shell and standard props](../../../README.md#shell-and-standard-props)
 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
/** The per-session composer-block registry (one instance per plugin fiber). */
export class ComposerBlockRegistry {
    stores = new Map();
    /** @inheritdoc */
    set(sessionId, block) {
        const store = this.storeFor(sessionId);
        const current = store.getSnapshot();
        if (current?.reason === block?.reason)
            return;
        store.set(block);
    }
    /** @inheritdoc */
    storeFor(sessionId) {
        const existing = this.stores.get(sessionId);
        if (existing !== undefined)
            return existing;
        const created = createSnapshotStore(undefined);
        this.stores.set(sessionId, created);
        return created;
    }
    /** @inheritdoc */
    forget(sessionId) {
        this.stores.delete(sessionId);
    }
}
//# sourceMappingURL=blocks.js.map