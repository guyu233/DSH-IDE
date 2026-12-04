/**
 * Classify one stat. A directory, a symbolic link whatever it points to, or
 * another non-regular entry still exists; failures that do not describe the
 * path leave it unconfirmed.
 * @param result - Host stat result.
 * @returns the definitive presence, or undefined.
 */
function presenceOf(result) {
    if (result.ok)
        return 'present';
    switch (result.error.code) {
        case 'workspace-file/not-regular-file':
            return 'present';
        case 'workspace-file/not-found':
            return 'absent';
        default:
            return undefined;
    }
}
/**
 * Create presence sources over one stat function.
 * @param stat - Session-authorized Host stat.
 * @returns sources the caller disposes with its plugin.
 */
export function createPathPresence(stat) {
    const lifetime = new AbortController();
    const entries = new Map();
    const publish = (entry, presence) => {
        entry.presence = presence;
        for (const listener of [...entry.listeners])
            listener();
    };
    const probe = (entry, sessionId, path) => {
        if (entry.probing || entry.presence !== undefined || lifetime.signal.aborted)
            return;
        entry.probing = true;
        // Cancellation and carrier faults resolve as failures. Only a Remote
        // assembly fault rejects: it stays an unhandled rejection so the fault is
        // reported, and the pair stays unconfirmed for the next subscriber.
        void stat(sessionId, path, lifetime.signal).then((result) => {
            const presence = presenceOf(result);
            // A confirmation recorded while this stat was outstanding is newer.
            if (presence === undefined || entry.presence !== undefined || lifetime.signal.aborted)
                return;
            publish(entry, presence);
        }).finally(() => { entry.probing = false; });
    };
    const entryFor = (sessionId, path) => {
        const key = JSON.stringify([sessionId, path]);
        const existing = entries.get(key);
        if (existing !== undefined)
            return existing;
        const entry = {
            presence: undefined,
            probing: false,
            listeners: new Set(),
            source: {
                getSnapshot: () => entry.presence,
                subscribe: (listener) => {
                    entry.listeners.add(listener);
                    probe(entry, sessionId, path);
                    return () => { entry.listeners.delete(listener); };
                },
            },
        };
        entries.set(key, entry);
        return entry;
    };
    return {
        source: (sessionId, path) => entryFor(sessionId, path).source,
        confirm(sessionId, path) {
            const entry = entryFor(sessionId, path);
            if (entry.presence !== 'present')
                publish(entry, 'present');
        },
        dispose() {
            lifetime.abort();
        },
    };
}
//# sourceMappingURL=path-presence.js.map