/**
 * Session activities: the `sessionActivities` service through which plugins
 * report the work of a Session, and the Session island the panel's header
 * toggle draws from the work that is ongoing.
 */
import { shallowEqual } from '@deepseek-ai/dsh-client-store';
/**
 * Whether two activity lists carry the same activities, so an invalidation
 * with an unchanged list repaints nothing.
 * @param left - the list read before.
 * @param right - the list read now.
 * @returns whether both hold the same activities with the same statuses, in the same order.
 */
function sameActivities(left, right) {
    return left.length === right.length && left.every((activity, index) => shallowEqual(activity, right[index]));
}
/**
 * Whether two island snapshots show the same work, so a recomputation that
 * changed nothing keeps the published identity.
 * @param left - current snapshot.
 * @param right - recomputed snapshot.
 * @returns whether both carry the same parts for the same Sessions, in the same order.
 */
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
 * Whether the Session island counts an activity: only work that is ongoing
 * now, which leaves out what waits, what ended, and what is idle.
 * @param activity - one reported activity.
 * @returns whether it runs or winds down.
 */
function isOngoing(activity) {
    return activity.status === 'running' || activity.status === 'stopping';
}
/** One source's observed snapshot for one held Session. */
class Observation {
    source;
    /** The list last read from the source's snapshot. */
    activities;
    /** Unsubscribes from the source's snapshot for this Session. */
    release;
    /**
     * Start observing one source for one held Session.
     * @param source - the registered source.
     * @param sessionId - Session the service holds.
     * @param changed - called after the snapshot invalidates with a list that differs from its last.
     */
    constructor(source, sessionId, changed) {
        this.source = source;
        const snapshot = source.observe(sessionId);
        // Subscribing first starts lazy streams before reading the initial snapshot;
        // callers notify once after storing every new observation, so synchronous
        // invalidations during subscribe are absorbed by the initial read below.
        let initializing = true;
        this.release = snapshot.subscribe(() => {
            if (initializing)
                return;
            const next = snapshot.getSnapshot();
            if (sameActivities(this.activities, next))
                return;
            this.activities = next;
            changed();
        });
        this.activities = snapshot.getSnapshot();
        initializing = false;
    }
    /**
     * What the Session island shows for this source. A source with nothing
     * ongoing keeps a part that counts zero, so the toggle can show the part leave.
     * @returns the part under the source's id.
     */
    part() {
        const { id, title, uncounted } = this.source;
        const ongoing = this.activities.filter(isOngoing).length;
        return { id, title: title(), count: uncounted === true && ongoing > 0 ? undefined : ongoing };
    }
}
/**
 * Provider of the `sessionActivities` service and owner of the Session
 * island's state. Sources register for as long as their plugin runs and are
 * asked to report a Session only while its toggle holds it, so a source's
 * streams follow the toggle rather than the panel.
 */
export class SessionActivityHub {
    sections;
    /** What each held Session's island shows; the snapshot keeps its identity until a part changes. */
    island;
    listeners = new Set();
    /** Registered sources by id, in registration order. */
    sources = new Map();
    held = new Map();
    offSections;
    cache = new Map();
    dirty = true;
    disposed = false;
    /**
     * Follow the section roster, which orders the island's parts.
     * @param sections - the roster in the reader's order; it also reports locale changes.
     */
    constructor(sections) {
        this.sections = sections;
        this.island = {
            getSnapshot: () => this.read(),
            subscribe: (listener) => {
                this.listeners.add(listener);
                return () => { this.listeners.delete(listener); };
            },
        };
        // The roster follows the reader's order and the locale; a locale change
        // also re-reads every title, since a source resolves its own copy per call.
        this.offSections = sections.subscribe(() => { this.changed(); });
    }
    registerSource(source) {
        const { id } = source;
        if (this.sources.has(id))
            throw new Error(`sessionActivities: source "${id}" is already registered`);
        this.sources.set(id, source);
        // A source that joins while toggles are mounted starts its own reports only.
        for (const held of this.held.values())
            this.observe(held, source);
        this.changed();
        let disposed = false;
        return () => {
            if (disposed || this.sources.get(id) !== source)
                return;
            disposed = true;
            this.sources.delete(id);
            for (const held of this.held.values()) {
                held.observations.get(id)?.release();
                held.observations.delete(id);
            }
            this.changed();
        };
    }
    /**
     * Hold one Session's activities live while its toggle is mounted. Holds are
     * counted, so several mounted toggles of one Session share one report per
     * source, and the last release ends it.
     * @param sessionId - Session whose toggle shows the island.
     * @returns the idempotent release for this hold.
     */
    hold(sessionId) {
        if (this.disposed)
            return () => { };
        const key = String(sessionId);
        let held = this.held.get(key);
        if (held === undefined) {
            held = { sessionId, refs: 0, observations: new Map() };
            this.held.set(key, held);
            for (const source of this.sources.values())
                this.observe(held, source);
        }
        held.refs += 1;
        this.changed();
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
            this.changed();
        };
    }
    /** Release every open report and stop following the roster. */
    dispose() {
        this.disposed = true;
        this.offSections();
        for (const held of this.held.values()) {
            for (const observation of held.observations.values())
                observation.release();
            held.observations.clear();
        }
        this.held.clear();
        this.sources.clear();
        this.listeners.clear();
    }
    /** Start one source's reports for one held Session. */
    observe(held, source) {
        held.observations.set(source.id, new Observation(source, held.sessionId, () => { this.changed(); }));
    }
    /** Mark the snapshot stale and tell every subscribed toggle to re-read it. */
    changed() {
        this.dirty = true;
        for (const listener of [...this.listeners])
            listener();
    }
    /** Recompute the island of every held Session, or return the cached snapshot. */
    read() {
        if (!this.dirty)
            return this.cache;
        this.dirty = false;
        const sections = this.sections.getSnapshot();
        const places = new Map(sections.map((section, index) => [section.id, index]));
        // A source without a section follows the ones that have one; the sort keeps registration order among equals.
        const place = (observation) => places.get(observation.source.id) ?? sections.length;
        const next = new Map();
        for (const { sessionId, observations } of this.held.values()) {
            next.set(sessionId, [...observations.values()]
                .sort((left, right) => place(left) - place(right))
                .map(observation => observation.part()));
        }
        if (!sameIsland(this.cache, next))
            this.cache = next;
        return this.cache;
    }
}
//# sourceMappingURL=activities.js.map