/**
 * Derived Session island snapshot for the header toggle: projects each held
 * Session's island-visible activities (`showOnIsland !== false`) into ordered
 * ongoing-work parts using the panel's section roster for display order and
 * locale refreshes.
 */
import { shallowEqual } from '@deepseek-ai/dsh-client-store';
/** Whether the Session island counts an activity item (`running` and `attention` only). */
function isIslandOngoing(item) {
    return item.status === 'running' || item.status === 'attention';
}
/** Build one island part for an activity and its current items in one Session. */
function partOf(activity, items) {
    const { id, title, uncounted } = activity;
    const ongoing = items.filter(isIslandOngoing).length;
    return { id, title: title(), count: uncounted === true && ongoing > 0 ? undefined : ongoing };
}
/** Whether two island snapshots carry the same parts for the same Sessions in the same order. */
function sameIsland(left, right) {
    if (left.size !== right.size)
        return false;
    for (const [sessionId, parts] of left) {
        const other = right.get(sessionId);
        if (other?.length !== parts.length)
            return false;
        if (!parts.every((part, index) => shallowEqual(part, other[index])))
            return false;
    }
    return true;
}
/**
 * Derive the Session island snapshot from the activity hub and optional section
 * roster. Orders island parts by `sections` (with activities outside the roster
 * following in registration order), keeps snapshot identity stable when no
 * part's id, title, or ongoing count changed, and subscribes upstream only
 * while a listener is attached.
 * @param activities - activity hub holding registered activities and per-Session item lists.
 * @param sections - optional section roster supplying display order and locale invalidations.
 * @returns an observable Session island snapshot.
 */
export function islandSource(activities, sections) {
    const compute = () => {
        const visible = activities.registeredActivities.getSnapshot().filter(activity => activity.showOnIsland !== false);
        const orderedSections = sections?.getSnapshot() ?? [];
        const places = new Map(orderedSections.map((section, index) => [section.id, index]));
        // An activity without a section follows the ones that have one; sort preserves registration order among equals.
        const place = (activity) => places.get(activity.id) ?? orderedSections.length;
        const ordered = [...visible].sort((left, right) => place(left) - place(right));
        const next = new Map();
        for (const [sessionId, byActivity] of activities.items.getSnapshot()) {
            next.set(sessionId, ordered.map(activity => partOf(activity, byActivity.get(activity.id))));
        }
        return next;
    };
    let cache = new Map();
    let published = cache;
    const listeners = new Set();
    let detach;
    const sync = () => {
        const next = compute();
        if (!sameIsland(cache, next))
            cache = next;
        return cache;
    };
    const onUpstream = () => {
        sync();
        if (cache === published)
            return;
        published = cache;
        for (const listener of [...listeners])
            listener();
    };
    return {
        getSnapshot: sync,
        subscribe: (listener) => {
            if (detach === undefined) {
                published = sync();
                const offItems = activities.items.subscribe(onUpstream);
                const offOrder = (sections ?? activities.registeredActivities).subscribe(onUpstream);
                detach = () => {
                    offItems();
                    offOrder();
                };
            }
            listeners.add(listener);
            return () => {
                if (!listeners.delete(listener) || listeners.size > 0)
                    return;
                detach();
                detach = undefined;
            };
        },
    };
}
//# sourceMappingURL=island.js.map