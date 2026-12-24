/**
 * Shares a single settings.describe reader across Client consumers. Refresh on Host invalidation and
 * incorporate confirmed write responses through {@link SettingsDescribeMirror.acceptView}.
 * @see [The describe mirror](../../README.md#the-describe-mirror)
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { SettingsNamespaceView } from '@deepseek-ai/dsh-api-remotes/client';
/** The full `settings.describe` answer the mirror serves. */
export interface SettingsDescribeView {
    /** Every namespace a live Host plugin registered, as the Host reported it. */
    namespaces: readonly SettingsNamespaceView[];
    /** Whether the settings provider accepts writes. */
    writable: boolean;
    /** Whether a native settings document exists for the Host to open. */
    hasDocument: boolean;
}
/** Mirror state every derived settings surface renders from. */
export interface SettingsMirrorSnapshot {
    /**
     * `ready` persists across later failed refreshes (the held view keeps serving);
     * `idle` means no answer is held and no read is running, so `ensure` will
     * start one.
     */
    status: 'idle' | 'loading' | 'ready';
    /** The last good answer; undefined until the first success. */
    view: SettingsDescribeView | undefined;
    /** The latest refresh failure message, cleared by the next success. */
    error: string | null;
}
/**
 * The owning plugin refreshes on Host invalidation. Consumers can also
 * revalidate after a conflict or an unconfirmed write and incorporate
 * confirmed write responses without issuing their own describe requests.
 */
export interface SettingsDescribeFace {
    /** @returns the current sync snapshot (stable reference until the next change). */
    getSnapshot(): SettingsMirrorSnapshot;
    /**
     * Observe snapshot replacements.
     * @param listener - invoked after each snapshot change.
     * @returns the disposer removing this listener.
     */
    subscribe(listener: () => void): () => void;
    /**
     * Wait for any active read or the first answer. A failed refresh retains the last view and sets `error`.
     * @param options - Set `refresh` to revalidate a held view after a conflict or an uncertain write.
     * @returns Settlement of all reads needed for the requested freshness.
     */
    ensure(options?: {
        refresh?: boolean;
    }): Promise<void>;
    /**
     * Fold one write answer's namespace view into the held view without a wire
     * read, invalidating any older read still in flight.
     * @param view - the namespace view a settings write answered with.
     */
    acceptView(view: SettingsNamespaceView): void;
}
/**
 * Serializes every Host `settings.describe` read behind one snapshot store.
 * Concurrent {@link load} calls fold into the in-flight read plus one rerun,
 * so an invalidation arriving mid-read is never lost and never duplicated.
 */
export declare class SettingsDescribeMirror implements SettingsDescribeFace {
    private readonly ctx;
    private readonly store;
    private inFlight;
    private rerun;
    private generation;
    /**
     * @param ctx - the providing plugin's context, whose `remote:settings`
     * namespace answers the describe read.
     */
    constructor(ctx: ClientContext);
    /** @returns the current sync snapshot (stable reference until the next change). */
    getSnapshot(): SettingsMirrorSnapshot;
    /**
     * Observe snapshot replacements.
     * @param listener - invoked after each snapshot change.
     * @returns the disposer removing this listener.
     */
    subscribe(listener: () => void): () => void;
    /**
     * Refresh from the Host. A call during an in-flight read marks one rerun
     * after it settles instead of racing a second wire read.
     * @returns settlement after this call's freshness is reflected.
     */
    load(): Promise<void>;
    /**
     * Wait for a shared read, optionally requesting a fresh Host answer.
     * @param options - A refresh joins any queued rerun or schedules one if a read is already on the wire.
     * @returns Settlement of the requested read.
     */
    ensure(options?: {
        refresh?: boolean;
    }): Promise<void>;
    /**
     * Fold one write answer's namespace view into the held view without a wire
     * read, and invalidate any read still in flight. With no held document, the
     * answer is not published as a partial document; an in-flight read reruns so
     * it cannot publish a document fetched before the write committed.
     * @param view - the namespace view a settings write answered with.
     */
    acceptView(view: SettingsNamespaceView): void;
    /**
     * Convenience row lookup on the held view.
     * @param ns - namespace identity.
     * @returns the namespace view, or undefined while unanswered or unregistered.
     */
    namespace(ns: string): SettingsNamespaceView | undefined;
    private run;
    private shouldRerun;
}
//# sourceMappingURL=settings-mirror.d.ts.map