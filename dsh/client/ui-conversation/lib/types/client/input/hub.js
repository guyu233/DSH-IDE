import { SessionInputShell } from "./facade.js";
import { reportMessageSubmission } from "./submission-analytics.js";
import { readConversationDraft } from "../stores.js";
/** Whether a draft must keep its Session: it holds browser-owned attachments that nothing can restore. */
function draftNeedsHold(input, session) {
    return input.attachmentIds.length > 0 && !session.removed;
}
/** Per-Session marker that a page unload discarded the draft's browser-owned attachments. */
const UNLOAD_MARK_PREFIX = 'dsh.composer-draft-attachments-unloaded';
/** Record that an unloading page held draft attachments for these Sessions. */
function writeUnloadMarks(sessionIds) {
    try {
        for (const sessionId of sessionIds)
            localStorage.setItem(`${UNLOAD_MARK_PREFIX}.${sessionId}`, '1');
    }
    catch (error) {
        console.error('conversation draft attachment unload marks could not be saved; a reload cannot report the loss', error);
    }
}
/** Remove one Session's unload marker. @returns whether the marker was present. */
function takeUnloadMark(sessionId) {
    try {
        const key = `${UNLOAD_MARK_PREFIX}.${sessionId}`;
        const marked = localStorage.getItem(key) !== null;
        localStorage.removeItem(key);
        return marked;
    }
    catch (error) {
        console.error('conversation draft attachment unload mark could not be read', error);
        return false;
    }
}
/** Session-addressed input facade registry (SessionInputResolver face + composer-layer extras). */
export class InputHub {
    rootCtx;
    t;
    shells = new WeakMap();
    /**
     * @param ctx - client root context (services resolved lazily per call — boot order stays free).
     * @param t - conversation-namespace translate thunk (reads the active locale at call time).
     */
    constructor(rootCtx, t) {
        this.rootCtx = rootCtx;
        this.t = t;
        // An unloading page discards the attachments of every draft that holds its Session.
        rootCtx.effect(() => {
            const onHide = () => { writeUnloadMarks(this.draftHeldSessions()); };
            // A back-forward cache restore keeps the drafts, so the marks just written are stale.
            const onShow = (event) => {
                if (!event.persisted)
                    return;
                for (const sessionId of this.draftHeldSessions())
                    takeUnloadMark(sessionId);
            };
            window.addEventListener('pagehide', onHide);
            window.addEventListener('pageshow', onShow);
            return () => {
                window.removeEventListener('pagehide', onHide);
                window.removeEventListener('pageshow', onShow);
            };
        }, 'conversation.input: draft attachment unload marks');
    }
    /**
     * Resolve the facade for one session-scope ctx (SessionInputResolver face).
     * @param actx - session-scope context.
     * @returns the resident per-session facade.
     */
    for(actx) {
        const sessions = this.sessions();
        const session = sessions.sessionOf(actx);
        const binding = session === undefined ? undefined : sessions.binding(session.sessionId);
        if (binding === undefined || binding.session !== session) {
            throw new Error('conversation.input.for requires a retained Session scope');
        }
        return this.shellFor(binding);
    }
    requestDraftInitialization(binding, options) {
        if (this.sessions().binding(binding.sessionId) !== binding) {
            throw new Error('conversation.input.requestDraftInitialization requires a retained Session binding');
        }
        return this.shellFor(binding).requestDraftInitialization(options);
    }
    /**
     * Resolve the resident shell for an already-retained, addressable Session binding.
     * Draft import completes before return. The Session scope owns input listeners,
     * the inject-managed catalog subscription, and shell teardown.
     * @param binding - session assembly handle.
     * @returns the shell.
     */
    shellFor(binding) {
        const existing = this.shells.get(binding);
        if (existing !== undefined)
            return existing;
        const { session, ctx: actx } = binding;
        const shell = new SessionInputShell({
            actx,
            submissionState: () => {
                const state = session.getSnapshot();
                const model = session.projections.faceOf('modelSelection').getSnapshot();
                const plan = session.projections.faceOf('plan').getSnapshot();
                const goal = session.projections.faceOf('goal').getSnapshot();
                const agentPreset = session.projections.faceOf('agentPreset').getSnapshot();
                const selection = model?.next ?? model?.lastUsed;
                return Object.freeze({
                    ...state.blank ? {} : { sessionId: state.sessionId },
                    ...selection == null ? {} : { model: Object.freeze({
                            provider: selection.provider, name: selection.model,
                            ...selection.reasoningEffort === undefined ? {} : { effort: selection.reasoningEffort },
                        }) },
                    runMode: plan?.active ? 'plan' : goal?.goal.phase === 'active' ? 'goal' : 'default',
                    running: state.running,
                    newSession: state.blank,
                    ...typeof agentPreset === 'string' ? { agentPreset } : {},
                });
            },
            messageSubmitted: (submission) => { reportMessageSubmission(this.rootCtx, submission); },
            inputTriggers: () => this.controller(actx),
            popup: () => this.popup(actx),
            inbox: session.projections.faceOf('inbox'),
            events: binding.eventSource,
            defaultSink: (text, attachmentIds, mode, signal, accept) => this.sink(session, text, attachmentIds, mode, signal, accept),
            quoteRemoveLabel: () => this.t('quote.remove'),
            session: () => session.getSnapshot(),
            composerBlock: () => this.conversation().blocks.storeFor(session.sessionId).getSnapshot(),
            steerQueue: () => { void this.steerQueue(session, shell); },
            commandAttachments: {
                serialize: async (ids) => {
                    const result = await this.conversation().serializeDraftAttachments(ids);
                    return result.attachments;
                },
                // Asymmetric with serialize on purpose: release settles AFTER the
                // submit RPC, where session teardown may already have unloaded the
                // conversation service (the same tolerance as the scope disposer
                // above); leaked preview URLs then die with the document.
                release: (ids) => {
                    const conversation = this.rootCtx.get('conversation');
                    for (const attachmentId of ids)
                        conversation?.releaseDraftAttachment(attachmentId);
                },
                unsupportedNotice: token => this.t('command.attachmentsUnsupported', {
                    command: token.trim().replace(/^\//u, ''),
                }),
            },
        });
        this.shells.set(binding, shell);
        // The one teardown axis: listeners, shell, and map entries all ride the
        // scope fiber (nothing here outlives the scope).
        actx.effect(() => {
            const offs = [
                actx.on('slash/input-begin-command', req => shell.beginCommand(req.claim, req.span) ? true : undefined),
                actx.on('slash/input-insert-reference', req => shell.insertReference(req.reference, req.span) ? true : undefined),
                actx.on('slash/input-consume-token', req => shell.consumeToken(req.guard) ? true : undefined),
                actx.on('slash/input-insert-text', req => shell.insertText(req.text, req.span, req.continue === true) ? true : undefined),
            ];
            return () => {
                for (const off of offs)
                    off();
                const drafts = shell.dispose();
                this.shells.delete(binding);
                // The draft hold keeps this scope while the draft has attachments, so teardown releases them for good.
                const conversation = this.rootCtx.get('conversation');
                for (const attachmentId of drafts)
                    conversation?.releaseDraftAttachment(attachmentId);
            };
        }, 'conversation.input: session shell');
        actx.effect(() => this.holdDraft(binding, shell), 'conversation.input: draft hold');
        actx.inject(['inputTriggers'], (scope) => {
            scope.effect(() => {
                shell.refreshLexiconSubscription();
                return () => { shell.refreshLexiconSubscription(); };
            }, 'conversation.input: reference catalogs');
        });
        shell.setDraft(readConversationDraft(binding.sessionId));
        // A reload discarded the browser-owned attachments; say so instead of dropping them silently.
        if (takeUnloadMark(binding.sessionId))
            shell.notify('error', this.t('attachments.unavailable'));
        return shell;
    }
    /**
     * Hold the Session without its event connection while its draft has attachments, so leaving the recent views
     * keeps the scope, and with it the shell and its attachments.
     * @returns disposer releasing the hold.
     */
    holdDraft(binding, shell) {
        const sessions = this.sessions();
        let reference;
        const release = () => {
            const held = reference;
            reference = undefined;
            held?.release();
        };
        const sync = () => {
            const needed = draftNeedsHold(shell.snapshot, binding.session.getSnapshot());
            if (needed === (reference !== undefined))
                return;
            if (!needed) {
                release();
                return;
            }
            const target = sessions.subagentAddress(binding.sessionId) ?? binding.sessionId;
            reference = sessions.retain(target, { source: 'draft', connection: false });
        };
        const stops = [shell.state.subscribe(sync), binding.session.subscribe(sync)];
        sync();
        return () => {
            for (const stop of stops)
                stop();
            release();
        };
    }
    /** Sessions a draft reference currently holds. */
    draftHeldSessions() {
        const sessions = this.sessions();
        // byId also lists retained subagent Sessions outside the Host list.
        return Object.keys(sessions.list.getSnapshot().byId)
            .filter(id => (sessions.retainInfo(id).getSnapshot().retainedBy.draft ?? 0) > 0);
    }
    /**
     * Resident shell by session id (service-face path; the provide channel has
     * normally created it already — this covers direct id-addressed access).
     * @param id - session id.
     * @returns the shell.
     */
    shell(id) {
        const binding = this.sessions().binding(id);
        if (binding === undefined)
            throw new Error(`conversation.input: session "${id}" resolved no binding`);
        return this.shellFor(binding);
    }
    /**
     * The InputBar-exclusive keyboard command face: the shell
     * satisfies it structurally; package-internal — handed through the
     * composer-bar entry's inject, never across a plugin boundary.
     * @param id - session id.
     * @returns the shell as the keyboard face.
     */
    keyboard(id) {
        return this.shell(id);
    }
    /**
     * Submit empty input to retry a failed generation through the ordinary composer. Stale
     * failures, active work, and drafts keep their current input unchanged.
     * @param id - retained ordinary Session identity.
     * @param failureSeq - failed turn/end sequence the displayed button addresses.
     */
    retry(id, failureSeq) {
        const binding = this.sessions().binding(id);
        if (binding === undefined
            || binding.session.projections.faceOf('conversationContinuation').getSnapshot() !== failureSeq)
            return;
        const session = binding.session.getSnapshot();
        const shell = this.shellFor(binding);
        const input = shell.snapshot;
        const inbox = binding.session.projections.faceOf('inbox').getSnapshot();
        if (session.running || session.removed || session.openState !== 'open' || session.subagent !== null
            || session.pendingSubmissions.length > 0 || input.phase !== 'plain'
            || input.draft.trim() !== '' || input.attachmentIds.length > 0
            || (inbox?.['next-turn'].length ?? 0) > 0
            || inbox?.['next-step'].some(message => message.source.kind === 'user')
            || this.conversation().blocks.storeFor(id).getSnapshot() !== undefined)
            return;
        shell.submit('queue', 'click', true);
    }
    /**
     * Query file intake without creating a Session input.
     * @param id - target Session.
     * @returns whether its mounted composer currently accepts files.
     */
    canPickFiles(id) {
        const binding = this.sessions().binding(id);
        return binding !== undefined && this.shells.get(binding)?.canPickFiles() === true;
    }
    /**
     * Open the target composer's file dialog under its live intake policy.
     * @param id - target Session.
     */
    pickFiles(id) {
        const binding = this.sessions().binding(id);
        if (binding !== undefined)
            this.shells.get(binding)?.pickFiles();
    }
    /**
     * Resolve the optional slash controller for composer chrome that launches
     * the shared candidate menu without typing a trigger.
     * @param id - session id.
     * @returns the resident controller, or undefined when no trigger provider is installed.
     */
    inputTriggers(id) {
        const binding = this.sessions().binding(id);
        return binding === undefined ? undefined : this.controller(binding.ctx);
    }
    /**
     * Default sink: prompt while the composer holds the sent draft. The session
     * is always a real host entity (materialized when its workspace was picked),
     * so there is exactly one path; a refused or failed prompt is an ordinary
     * prompt failure (banner via promptError, draft kept in the composer).
     */
    sink(session, text, attachmentIds, mode, signal, accept) {
        if (text === '' && attachmentIds.length === 0) {
            return session.prompt([], mode, signal).then(result => result.ok ? { kind: 'success' } : { kind: 'error' });
        }
        return this.conversation().sendSession(session, text, attachmentIds, mode, signal, accept);
    }
    /**
     * Submit every still-pending queued message through QueueDock Steer, in FIFO
     * request order — the same operation as the queue dock's per-row button.
     * An Agent stopping before a command (`session/steer-unavailable`) or a row already
     * claimed by the agent (`session/queue-item-not-found`) converges silently, while a
     * genuine failure surfaces as one composer notice. Repeated triggers
     * (e.g. two rapid empty-draft chords) rely on that `session/queue-item-not-found`
     * convergence: the snapshot may still list a row the host already steered,
     * and the duplicate Steer is a silent no-op.
     * @param session - the addressed host session.
     * @param shell - the resident shell (notice outlet).
     */
    async steerQueue(session, shell) {
        const inbox = session.projections.faceOf('inbox').getSnapshot();
        const queued = inbox?.['next-turn'] ?? [];
        if (queued.length === 0)
            return;
        for (const item of queued) {
            const result = await session.updateQueue(item.id, { kind: 'steer' });
            if (result.ok)
                continue;
            if (result.error.code === 'session/steer-unavailable' || result.error.code === 'session/queue-item-not-found')
                return;
            shell.notify('error', this.t('queue.steerFailed'));
            return;
        }
    }
    controller(actx) {
        if (this.sessions().sessionOf(actx) === undefined)
            return undefined;
        const inputTriggers = this.rootCtx.get('inputTriggers');
        return inputTriggers?.sessionOf(actx);
    }
    popup(actx) {
        if (this.sessions().sessionOf(actx) === undefined)
            return undefined;
        const command = this.rootCtx.get('commandUi');
        return command?.popupFor(actx);
    }
    sessions() {
        const sessions = this.rootCtx.get('sessions');
        if (sessions === undefined)
            throw new Error('conversation.input: sessions service unavailable');
        return sessions;
    }
    conversation() {
        const conversation = this.rootCtx.get('conversation');
        if (conversation === undefined)
            throw new Error('conversation.input: conversation service unavailable');
        return conversation;
    }
}
//# sourceMappingURL=hub.js.map