/** Per-Session target-neutral Conversation assembly. */
import { Service } from '@deepseek-ai/cordis';
import { WeakMapWithValues } from '@deepseek-ai/dsh-util-values';
import { createSnapshotStore, } from '@deepseek-ai/dsh-client-store';
import { inspectRequestPrompt } from "../contract/request-inspection.js";
import { inspectSystemPrompt } from "../contract/system-prompt.js";
import { ConversationNodeAssembler, ConversationUpdateError } from "./assembler.js";
import { ConversationEventRegistry } from "./event-registry.js";
import { HistoricalImageCache } from "./historical-images.js";
import { ConversationViewRegistry } from "./view-registry.js";
import { ConversationGroupRegistry } from "./group-registry.js";
import { ConversationInteractionRegistry } from "./interaction-registry.js";
import { UserTextRegistry } from "./user-text-registry.js";
class BoundConversation {
    feed;
    assembler;
    retained;
    snapshot;
    openTurn;
    viewStore;
    targetSources = new Map();
    revision = -1;
    frame;
    following = false;
    /** Whether the assembler holds the window at `revision`; a failed fold leaves nothing to extend incrementally. */
    folded = false;
    foldInherited = false;
    /** Whether the last cut withheld rows; the Chat offers no older pages only then. */
    inheritedHidden = false;
    disposeFeed = () => { };
    disposeRetained = () => { };
    /**
     * @param feed - the Session's contiguous event window.
     * @param assembler - this binding's Node assembler.
     * @param retained - whether any reference retains the `conversation` facet; assembly follows the feed only while true.
     */
    constructor(feed, assembler, retained) {
        this.feed = feed;
        this.assembler = assembler;
        this.retained = retained;
        this.viewStore = assembler;
        this.snapshot = createSnapshotStore(this.currentSnapshot());
        this.openTurn = createSnapshotStore(assembler.openTurn());
    }
    /**
     * Begin following facet retention; the owner registers this binding's disposal first,
     * so subscriptions acquired before a failed initial fold still have an owner.
     */
    start() {
        this.disposeRetained = this.retained.subscribe(() => { this.follow(this.retained.getSnapshot()); });
        this.follow(this.retained.getSnapshot());
    }
    target(target) {
        let source = this.targetSources.get(target);
        if (source === undefined) {
            const views = this.viewStore;
            source = {
                getSnapshot: () => views.get(target),
                subscribe: (listener) => {
                    const unsubscribe = this.snapshot.subscribe(listener);
                    this.activate(target);
                    return unsubscribe;
                },
            };
            this.targetSources.set(target, source);
        }
        return source;
    }
    activate(target) {
        this.publishing(() => this.assembler.activateTarget(target));
    }
    setInheritedHistoryFolded(folded) {
        if (folded === this.foldInherited)
            return;
        this.foldInherited = folded;
        if (this.following && this.folded)
            this.replace(this.feed.getSnapshot());
        if (this.snapshot.getSnapshot().inheritedHistoryFolded !== this.inheritedHidden)
            this.snapshot.set(this.currentSnapshot());
    }
    rebuild() {
        // A binding that does not follow holds no fold; following again rebuilds against the current registry.
        if (!this.following)
            return;
        this.publish(this.assembler.rebuildRegistry());
    }
    dispose() {
        this.following = false;
        this.disposeRetained();
        this.cancelFrame();
        this.disposeFeed();
    }
    /**
     * Start or stop following the feed. Starting folds the whole current window and publishes it at once;
     * stopping drops the fold and publishes the empty result.
     */
    follow(retained) {
        if (retained === this.following)
            return;
        this.following = retained;
        this.cancelFrame();
        if (!retained) {
            this.disposeFeed();
            this.disposeFeed = () => { };
            this.folded = false;
            this.publishing(() => {
                this.assembler.rebuildRegistry([], false);
                return this.assembler.flush();
            });
            return;
        }
        // A dispatch already in progress keeps a copy of its listeners, so the callback checks
        // whether the binding still follows rather than relying on unsubscription alone.
        this.disposeFeed = this.feed.subscribe(() => {
            if (this.following)
                this.accept(this.feed.getSnapshot());
        });
        this.foldWindow();
    }
    /** Fold the whole current window against the current registry and publish it synchronously. */
    foldWindow() {
        const window = this.cut(this.feed.getSnapshot());
        this.folded = false;
        this.cancelFrame();
        this.publishing(() => {
            this.assembler.rebuildRegistry(window.entries, window.hasMore);
            this.revision = window.revision;
            this.folded = true;
            return this.assembler.flush();
        });
    }
    replace(window) {
        const visible = this.cut(window);
        this.revision = window.revision;
        this.publish(this.assembler.replaceWindow(visible.entries, visible.hasMore));
    }
    /** The window the assembler folds: with the fold on, rows before the latest loaded inherited marker leave it as older history. */
    cut(window) {
        const marker = this.foldInherited
            ? window.entries.findLast(entry => entry.event.type === 'session/end-seed' && entry.event.data.inherited === true)?.event.seq
            : undefined;
        const entries = marker === undefined ? window.entries : window.entries.filter(entry => entry.event.seq >= marker);
        this.inheritedHidden = entries.length < window.entries.length;
        return { entries, hasMore: window.hasMore || this.inheritedHidden, revision: window.revision };
    }
    accept(window) {
        if (!this.folded) {
            this.foldWindow();
            return;
        }
        if (window.revision === this.revision)
            return;
        if (window.revision !== this.revision + 1 || window.change.kind === 'replace') {
            this.replace(window);
            return;
        }
        this.revision = window.revision;
        switch (window.change.kind) {
            case 'prepend':
                this.publish(this.assembler.prepend(window.change.entries, window.hasMore));
                return;
            case 'append': {
                let publication = 'none';
                for (const event of window.change.entries) {
                    const next = this.assembler.append(event);
                    if (next === 'immediate' || publication === 'none')
                        publication = next;
                }
                this.publish(publication);
                return;
            }
            case 'settle-assistant':
                this.publish(this.assembler.settleAssistant(window.change.attemptId, window.change.entry));
                return;
        }
    }
    publish(publication) {
        if (publication === 'none')
            return;
        if (publication === 'animation-frame' && typeof requestAnimationFrame === 'function') {
            if (this.frame !== undefined)
                return;
            // Cross three paint opportunities before publishing high-frequency stream updates.
            this.frame = requestAnimationFrame(() => {
                this.frame = requestAnimationFrame(() => {
                    this.frame = requestAnimationFrame(() => {
                        this.frame = undefined;
                        this.flush();
                    });
                });
            });
            return;
        }
        this.cancelFrame();
        this.flush();
    }
    cancelFrame() {
        if (this.frame !== undefined && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.frame);
        }
        this.frame = undefined;
    }
    flush() {
        this.publishing(() => this.assembler.flush());
    }
    /** Publish an assembler result, including a complete rebuild that the assembler finished before it reported a failure. */
    publishing(operation) {
        let changed;
        try {
            changed = operation();
        }
        catch (error) {
            if (error instanceof ConversationUpdateError && error.rebuilt)
                this.publishSnapshot(true);
            throw error;
        }
        this.publishSnapshot(changed);
    }
    publishSnapshot(changed) {
        if (changed)
            this.snapshot.set(this.currentSnapshot());
        this.openTurn.set(this.assembler.openTurn());
    }
    currentSnapshot() {
        return {
            views: this.viewStore,
            activeTargets: this.assembler.activityTargets(),
            inheritedHistoryFolded: this.inheritedHidden,
        };
    }
}
/** Root service owning Conversation registries and per-Session bindings. */
export class UiConversation extends Service {
    sessions;
    /** Registry of event matchers and target snapshot builders. */
    events;
    /** Registry of target View definitions. */
    views;
    /** Business grouping rules over already materialized target Nodes. */
    groups;
    /** Pure text rules and parser snapshots, independent of durable Session assembly. */
    userText;
    /** Plugin-owned handlers for selection and context-menu gestures. */
    interactions;
    bindings = new WeakMapWithValues();
    images;
    /**
     * @param ctx - owning Client context.
     * @param sessions - Session Controller object layer.
     */
    constructor(ctx, sessions) {
        super(ctx, 'uiConversation');
        this.sessions = sessions;
        this.events = new ConversationEventRegistry(ctx);
        this.views = new ConversationViewRegistry(ctx);
        this.groups = new ConversationGroupRegistry(ctx, this.views);
        this.userText = new UserTextRegistry(ctx);
        this.interactions = new ConversationInteractionRegistry(ctx);
        this.images = new HistoricalImageCache(ctx, sessions);
        const rebuild = () => {
            for (const record of this.bindings.values)
                record.binding.rebuild();
        };
        let rebuildQueued = false;
        const scheduleRebuild = () => {
            if (rebuildQueued)
                return;
            rebuildQueued = true;
            queueMicrotask(() => {
                rebuildQueued = false;
                rebuild();
            });
        };
        ctx.effect(() => {
            const disposeEvents = this.events.subscribe(scheduleRebuild);
            const disposeViews = this.views.subscribe(scheduleRebuild);
            const disposeGroups = this.groups.subscribe(scheduleRebuild);
            return () => {
                disposeGroups();
                disposeViews();
                disposeEvents();
                for (const record of [...this.bindings.values])
                    this.drop(record, true);
            };
        }, 'ui-conversation assembly');
    }
    /**
     * Resolve the Conversation binding for one Controller binding or Session id.
     * @param source - Session binding or identity.
     * @returns stable Conversation binding.
     * @throws if the Session is unknown or its binding is no longer current.
     */
    binding(source) {
        const sessionId = typeof source === 'string' ? source : source.sessionId;
        const owner = typeof source === 'string' ? this.sessions.binding(source) : source;
        if (owner === undefined)
            throw new Error(`uiConversation.binding: unknown session "${sessionId}"`);
        if (this.sessions.binding(sessionId) !== owner) {
            throw new Error(`uiConversation.binding: inactive session "${sessionId}"`);
        }
        const current = this.bindings.get(owner);
        if (current !== undefined)
            return current.binding;
        const binding = new BoundConversation(owner.eventSource, new ConversationNodeAssembler(this.events, this.views, this.groups), this.retainedConversation(owner));
        const record = { source: owner, binding, disposeScope: () => { } };
        this.bindings.set(owner, record);
        const disposeScope = owner.ctx.effect(() => () => { this.drop(record, false); }, 'ui-conversation binding');
        record.disposeScope = () => { void disposeScope(); };
        try {
            binding.start();
        }
        catch (error) {
            // A failed initial fold leaves no binding behind, so the next resolution starts afresh.
            this.drop(record, true);
            throw error;
        }
        return binding;
    }
    /**
     * Whether a reference retains the `conversation` facet of this exact binding; a same-id
     * replacement generation's counts do not apply to a binding that is no longer current.
     */
    retainedConversation(owner) {
        const info = this.sessions.retainInfo(owner.sessionId);
        return {
            getSnapshot: () => this.sessions.binding(owner.sessionId) === owner
                && (info.getSnapshot().retainedFacets?.conversation ?? 0) > 0,
            subscribe: listener => info.subscribe(listener),
        };
    }
    /**
     * Resolve one Gateway-authorized durable image URL, cached per Session so
     * every Conversation target shares one read and one browser URL.
     * @param sessionId - Session binding that owns the cached URL lifetime.
     * @param attachment - Durable image reference from a session event.
     * @returns browser URL valid until the Session binding is released.
     */
    imageUrl(sessionId, attachment) {
        return this.images.resolve(sessionId, attachment);
    }
    /**
     * Read a cached durable image URL synchronously when one is available.
     * @param sessionId - Session binding that owns the cached URL lifetime.
     * @param attachment - Durable image reference from a session event.
     * @returns current preview or canonical URL, if cached.
     */
    peekImageUrl(sessionId, attachment) {
        return this.images.peek(sessionId, attachment);
    }
    /**
     * Adopt an already-displayable URL for one durable reference (see
     * HistoricalImageCache.seed): the transcript node then renders it without a
     * byte round-trip.
     * @param sessionId - Session binding that owns the cached URL lifetime.
     * @param attachment - Durable image reference the URL displays.
     * @param url - browser URL to adopt.
     * @returns whether the cache took URL ownership.
     */
    seedImageUrl(sessionId, attachment, url) {
        return this.images.seed(sessionId, attachment, url);
    }
    /**
     * Interpret a system message or surface replacement for target-owned prompt Definitions.
     * @param previous - System facts at the preceding relevant loaded event.
     * @param event - Durable system message or positional replacement.
     * @returns Immutable prompt interpretation at this event.
     */
    inspectSystemPrompt(previous, event) {
        return inspectSystemPrompt(previous, event);
    }
    /**
     * Canonicalize one `request/header` event against the previous prompt state
     * and the `system/message` node in force.
     *
     * A pure interpretation shared by the Chat and Trajectory Definitions, exposed
     * as a service method because cross-plugin value imports are forbidden in
     * client bundles.
     * @param previous - prompt recorded by the preceding loaded header, if any.
     * @param event - the `request/header` session event to interpret.
     * @param system - effective prompt after loaded surface replacements, if any.
     * @returns the canonical prompt snapshot and any model-visible change.
     */
    inspectRequestPrompt(previous, event, system) {
        return inspectRequestPrompt(previous, event, system);
    }
    drop(record, releaseScope) {
        if (this.bindings.get(record.source) !== record)
            return;
        this.bindings.delete(record.source);
        record.binding.dispose();
        if (releaseScope)
            record.disposeScope();
    }
}
//# sourceMappingURL=assembly.js.map