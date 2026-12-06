/**
 * Session activities: the `sessionActivities` service through which plugins
 * report the work of a Session, and the Session island the panel's header
 * toggle draws from the work that is ongoing.
 */
import { type ObservableSnapshot } from '@deepseek-ai/dsh-client-store';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { SectionSource } from './sections.ts';
import type { SessionIsland } from './slots.ts';
/** Where one activity is in its life. */
export type SessionActivityStatus = 
/** Accepted and waiting for something before it runs. */
'queued'
/** At work now. */
 | 'running'
/** Asked to end and still winding down. */
 | 'stopping'
/** Ended without a failure of its own, by finishing or on request. */
 | 'done'
/** Ended in a failure. */
 | 'failed'
/** Idle or not started: it neither runs nor waits to run. */
 | 'inactive';
/** One unit of a Session's work as its source reports it, such as one background job or one subagent. */
export interface SessionActivity {
    /** Identity within its source, the same for as long as the source lists the activity. */
    readonly id: string;
    /** Where the activity is in its life. */
    readonly status: SessionActivityStatus;
}
/**
 * One kind of work a plugin reports for Sessions. The source owns its title,
 * which activities it lists, and each one's status; its icon registers in the
 * keyed `conversation.session.panel.activity.icon` slot under the same `id`,
 * and the service owns what the Session island shows of them.
 */
export interface SessionActivitySource {
    /**
     * Unique id of the source. A source whose work a Session panel section lists
     * uses that section's registration id, which puts its island part at the
     * section's place in the reader's order; any other source follows those. The
     * same id keys the source's icon in `conversation.session.panel.activity.icon`.
     */
    readonly id: string;
    /**
     * Name of the work, such as "Subagents".
     * @returns the name in the active locale.
     */
    readonly title: () => string;
    /**
     * Set for work without a number, such as a single process: its island part
     * then shows the icon and title without a count.
     */
    readonly uncounted?: boolean | undefined;
    /**
     * Return an observable snapshot of one Session's activities. The service
     * calls this once for each Session it holds (a Session whose header toggle
     * is mounted) and subscribes to the returned snapshot for as long as the
     * hold and source last, so a source keeps data live — such as a roster
     * stream — only while subscribed.
     * @param sessionId - Session whose activities to observe.
     * @returns an observable snapshot carrying the Session's complete current list of activities.
     */
    readonly observe: (sessionId: SessionId) => ObservableSnapshot<readonly SessionActivity[]>;
}
/** The `sessionActivities` service: where plugins report the work of Sessions. */
export interface SessionActivities {
    /**
     * Register a source of activities; the caller holds the returned disposer
     * in its own `ctx.effect`, so the source lives as long as its plugin.
     * @param source - the kind of work to report.
     * @returns the idempotent disposer, which also releases the source's open reports.
     * @throws when a source with the same id is registered.
     */
    registerSource(source: SessionActivitySource): () => void;
}
/**
 * Provider of the `sessionActivities` service and owner of the Session
 * island's state. Sources register for as long as their plugin runs and are
 * asked to report a Session only while its toggle holds it, so a source's
 * streams follow the toggle rather than the panel.
 */
export declare class SessionActivityHub implements SessionActivities {
    private readonly sections;
    /** What each held Session's island shows; the snapshot keeps its identity until a part changes. */
    readonly island: ObservableSnapshot<SessionIsland>;
    private readonly listeners;
    /** Registered sources by id, in registration order. */
    private readonly sources;
    private readonly held;
    private readonly offSections;
    private cache;
    private dirty;
    private disposed;
    /**
     * Follow the section roster, which orders the island's parts.
     * @param sections - the roster in the reader's order; it also reports locale changes.
     */
    constructor(sections: SectionSource);
    registerSource(source: SessionActivitySource): () => void;
    /**
     * Hold one Session's activities live while its toggle is mounted. Holds are
     * counted, so several mounted toggles of one Session share one report per
     * source, and the last release ends it.
     * @param sessionId - Session whose toggle shows the island.
     * @returns the idempotent release for this hold.
     */
    hold(sessionId: SessionId): () => void;
    /** Release every open report and stop following the roster. */
    dispose(): void;
    /** Start one source's reports for one held Session. */
    private observe;
    /** Mark the snapshot stale and tell every subscribed toggle to re-read it. */
    private changed;
    /** Recompute the island of every held Session, or return the cached snapshot. */
    private read;
}
//# sourceMappingURL=activities.d.ts.map