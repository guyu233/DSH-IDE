/**
 * Create the section registry and its aggregated observable.
 * Individual section sources are subscribed only while at least one page listener is attached.
 * @returns the service registry and its observable snapshot source.
 */
export function createSectionLedger() {
    const entries = new Map();
    const listeners = new Set();
    let nextSeq = 0;
    let dirty = true;
    let cached = [];
    const notify = () => {
        dirty = true;
        for (const listener of [...listeners])
            listener();
    };
    const attach = (entry) => {
        entry.unsubscribe = entry.source.subscribe(notify);
    };
    const detach = (entry) => {
        const off = entry.unsubscribe;
        if (off === undefined)
            return;
        entry.unsubscribe = undefined;
        off();
    };
    const rebuild = () => {
        const ordered = [...entries.values()].sort((a, b) => a.order - b.order || a.seq - b.seq);
        return ordered.map(entry => ({ id: entry.id, snapshot: entry.source.getSnapshot() }));
    };
    const registry = {
        register: (registration) => {
            const existing = entries.get(registration.id);
            if (existing !== undefined)
                detach(existing);
            const entry = {
                id: registration.id,
                order: registration.order ?? 0,
                seq: nextSeq++,
                source: registration.source,
            };
            entries.set(registration.id, entry);
            if (listeners.size > 0)
                attach(entry);
            notify();
            return () => {
                if (entries.get(registration.id) !== entry)
                    return;
                detach(entry);
                entries.delete(registration.id);
                notify();
            };
        },
    };
    const source = {
        getSnapshot: () => {
            if (dirty) {
                cached = rebuild();
                dirty = false;
            }
            return cached;
        },
        subscribe: (listener) => {
            const wasEmpty = listeners.size === 0;
            listeners.add(listener);
            if (wasEmpty) {
                dirty = true;
                for (const entry of entries.values())
                    attach(entry);
            }
            return () => {
                listeners.delete(listener);
                if (listeners.size === 0) {
                    for (const entry of entries.values())
                        detach(entry);
                    dirty = true;
                }
            };
        },
    };
    return { registry, source };
}
//# sourceMappingURL=section-ledger.js.map