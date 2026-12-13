function sameAction(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined || left.kind !== right.kind)
        return false;
    if (left.kind === 'goto' && right.kind === 'goto')
        return left.onClick === right.onClick;
    return true;
}
function sameUsage(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined)
        return false;
    return left.tokens === right.tokens && left.durationMs === right.durationMs;
}
function sameDetails(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined)
        return false;
    if (left.title !== right.title || left.statusText !== right.statusText)
        return false;
    const leftDescription = left.description;
    const rightDescription = right.description;
    if (leftDescription !== rightDescription) {
        if (leftDescription === undefined || rightDescription === undefined || leftDescription.length !== rightDescription.length)
            return false;
        if (!leftDescription.every((line, index) => line === rightDescription[index]))
            return false;
    }
    return sameUsage(left.usage, right.usage);
}
function sameContextMenu(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined || left.kind !== right.kind)
        return false;
    return JSON.stringify(left.value) === JSON.stringify(right.value);
}
function sameItem(left, right) {
    if (left === right)
        return true;
    return left.id === right.id
        && left.status === right.status
        && left.text === right.text
        && left.icon === right.icon
        && left.time === right.time
        && left.weight === right.weight
        && left.onStop === right.onStop
        && sameAction(left.action, right.action)
        && sameContextMenu(left.contextMenu, right.contextMenu)
        && sameDetails(left.details, right.details);
}
/**
 * Whether two activity item lists carry the same items, so an invalidation
 * with an unchanged list repaints nothing.
 * @param left - the list read before.
 * @param right - the list read now.
 * @returns whether both hold equivalent items in the same order.
 */
function sameItems(left, right) {
    if (left.length !== right.length)
        return false;
    for (let index = 0; index < left.length; index += 1) {
        if (!sameItem(left[index], right[index]))
            return false;
    }
    return true;
}
/** One activity's observed snapshot for one held Session. */
class Observation {
    activity;
    /** The list last read from the activity's snapshot, with fallback state-change timestamps filled in. */
    items;
    /** Unsubscribes from the activity's snapshot for this Session. */
    release;
    /** Last observed status and fallback timestamp per item id. */
    tracked = new Map();
    /**
     * Start observing one activity for one held Session.
     * @param activity - the registered activity.
     * @param sessionId - Session the service holds.
     * @param changed - called after the snapshot invalidates with a list that differs from its last.
     */
    constructor(activity, sessionId, changed) {
        this.activity = activity;
        const snapshot = activity.observe(sessionId);
        // Subscribing first starts lazy streams before reading the initial snapshot;
        // callers notify once after storing every new observation, so synchronous
        // invalidations during subscribe are absorbed by the initial read below.
        let initializing = true;
        this.release = snapshot.subscribe(() => {
            if (initializing)
                return;
            const next = this.withFallbackTimestamps(snapshot.getSnapshot());
            if (sameItems(this.items, next))
                return;
            this.items = next;
            changed();
        });
        this.items = this.withFallbackTimestamps(snapshot.getSnapshot());
        initializing = false;
    }
    /** Stamp a stable fallback numeric `time` on any item whose activity omitted one (`undefined`); preserve explicit `null` and strings. */
    withFallbackTimestamps(raw) {
        const seen = new Set();
        let needsCopy = false;
        for (const item of raw) {
            seen.add(item.id);
            if (item.time === undefined)
                needsCopy = true;
        }
        for (const id of this.tracked.keys()) {
            if (!seen.has(id))
                this.tracked.delete(id);
        }
        if (!needsCopy) {
            for (const item of raw) {
                if (typeof item.time === 'number')
                    this.tracked.set(item.id, { status: item.status, at: item.time });
                else
                    this.tracked.delete(item.id);
            }
            return raw;
        }
        const now = Date.now();
        return raw.map((item) => {
            if (item.time !== undefined) {
                if (typeof item.time === 'number')
                    this.tracked.set(item.id, { status: item.status, at: item.time });
                else
                    this.tracked.delete(item.id);
                return item;
            }
            const previous = this.tracked.get(item.id);
            const at = previous !== undefined && previous.status === item.status ? previous.at : now;
            this.tracked.set(item.id, { status: item.status, at });
            return { ...item, time: at };
        });
    }
}
/**
 * Provider of the `sessionPanelActivities` service and owner of registered
 * activities and per-Session observed item lists. Activities register for as
 * long as their plugin runs and are asked to report a Session only while a
 * toggle or panel holds it.
 */
export class SessionPanelActivityHub {
    /** Registered activities in registration order; identity-stable between registrations. */
    registeredActivities;
    /** Current activity item lists by Session and activity id; identity-stable between changes. */
    items;
    registryListeners = new Set();
    itemListeners = new Set();
    /** Registered activities by id, in registration order. */
    activities = new Map();
    held = new Map();
    activitiesCache = [];
    activitiesDirty = false;
    itemsCache = new Map();
    itemsDirty = false;
    disposed = false;
    /** Create the activity hub. */
    constructor() {
        this.registeredActivities = {
            getSnapshot: () => this.readActivities(),
            subscribe: (listener) => {
                this.registryListeners.add(listener);
                return () => { this.registryListeners.delete(listener); };
            },
        };
        this.items = {
            getSnapshot: () => this.readItems(),
            subscribe: (listener) => {
                this.itemListeners.add(listener);
                return () => { this.itemListeners.delete(listener); };
            },
        };
    }
    register(activity) {
        const { id } = activity;
        if (this.activities.has(id)) {
            throw /* plain-error: duplicate plugin activity registration is a synchronous programmer invariant violation */ new Error(`sessionPanelActivities: activity "${id}" is already registered`);
        }
        this.activities.set(id, activity);
        // An activity that joins while holders are mounted starts its own reports only.
        for (const held of this.held.values()) {
            this.observe(held, activity);
            held.itemsCache = undefined;
        }
        this.registryChanged();
        let disposed = false;
        return () => {
            if (disposed || this.activities.get(id) !== activity)
                return;
            disposed = true;
            this.activities.delete(id);
            for (const held of this.held.values()) {
                held.observations.get(id)?.release();
                held.observations.delete(id);
                held.itemsCache = undefined;
            }
            this.registryChanged();
        };
    }
    /**
     * Hold one Session's activity items live while its toggle or panel is
     * mounted. Holds are counted, so several mounted views of one Session share
     * one report per activity, and the last release ends it.
     * @param sessionId - Session whose activities to hold.
     * @returns the idempotent release for this hold.
     */
    hold(sessionId) {
        if (this.disposed)
            return () => { };
        const key = String(sessionId);
        let held = this.held.get(key);
        const isNew = held === undefined;
        if (held === undefined) {
            held = { sessionId, refs: 0, observations: new Map(), itemsCache: undefined };
            this.held.set(key, held);
            for (const activity of this.activities.values())
                this.observe(held, activity);
        }
        held.refs += 1;
        if (isNew)
            this.dataChanged();
        let released = false;
        return () => {
            if (released || this.disposed)
                return;
            released = true;
            held.refs -= 1;
            if (held.refs > 0)
                return;
            for (const observation of held.observations.values())
                observation.release();
            held.observations.clear();
            this.held.delete(key);
            this.dataChanged();
        };
    }
    /** Release every open report and clear listeners. */
    dispose() {
        this.disposed = true;
        for (const held of this.held.values()) {
            for (const observation of held.observations.values())
                observation.release();
            held.observations.clear();
        }
        this.held.clear();
        this.activities.clear();
        this.registryListeners.clear();
        this.itemListeners.clear();
    }
    /** Start one activity's reports for one held Session. */
    observe(held, activity) {
        held.observations.set(activity.id, new Observation(activity, held.sessionId, () => {
            held.itemsCache = undefined;
            this.dataChanged();
        }));
    }
    /** Notify roster and item listeners once after an activity joins or leaves. */
    registryChanged() {
        this.activitiesDirty = true;
        this.itemsDirty = true;
        for (const listener of [...this.registryListeners])
            listener();
        for (const listener of [...this.itemListeners])
            listener();
    }
    /** Mark the item snapshot stale and notify subscribers. */
    dataChanged() {
        this.itemsDirty = true;
        for (const listener of [...this.itemListeners])
            listener();
    }
    readActivities() {
        if (!this.activitiesDirty)
            return this.activitiesCache;
        this.activitiesDirty = false;
        this.activitiesCache = [...this.activities.values()];
        return this.activitiesCache;
    }
    readItems() {
        if (!this.itemsDirty)
            return this.itemsCache;
        this.itemsDirty = false;
        const next = new Map();
        for (const held of this.held.values()) {
            let byActivity = held.itemsCache;
            if (byActivity === undefined) {
                const built = new Map();
                for (const [id, observation] of held.observations)
                    built.set(id, observation.items);
                byActivity = built;
                held.itemsCache = byActivity;
            }
            next.set(held.sessionId, byActivity);
        }
        this.itemsCache = next;
        return this.itemsCache;
    }
}
//# sourceMappingURL=activities.js.map