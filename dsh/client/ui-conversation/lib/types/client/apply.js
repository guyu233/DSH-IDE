import { IconPaperclipOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client';
import { UiConversation } from "./conversation/assembly.js";
import { UserText, PlainUserText, SessionReference } from "./user-text/UserText.js";
import { sessionReferenceRule } from "./user-text/session-reference-rule.js";
import { collapseWhitespaceRule, trimWhitespaceRule } from "./user-text/whitespace-rules.js";
import { inputBarChildren } from "./contract/slots.js";
import { createConversationStore, readConversationViewPreference } from "./stores.js";
import { formatFileMention } from '@deepseek-ai/dsh-file-reference/grammar';
import { workspaceTitleOf } from '@deepseek-ai/dsh-util-workspace-path';
import { ConversationController, UnsupportedImageMediaTypeError, isImageMediaType } from "./service.js";
import { ComposerBlockRegistry } from "./input/blocks.js";
import { InputHub } from "./input/hub.js";
import { createComposerFileIntake } from "./input/file-intake.js";
import { ComposerSubmissionPolicy } from "./input/submission-policy.js";
import { queueDockEntry } from "./queue/QueueDock.js";
import { EnterBehaviorRow } from "./settings/EnterBehaviorRow.js";
import { ConversationRoot } from "./skeleton/ConversationRoot.js";
import { ConversationContent } from "./skeleton/ConversationContent.js";
import { ConversationPanel } from "./skeleton/ConversationPanel.js";
import { ConversationHeader } from "./skeleton/ConversationHeader.js";
import { ConversationSession, ConversationSessionHeader } from "./skeleton/ConversationSession.js";
import { InputBar } from "./skeleton/InputBar.js";
import { todoDockEntry } from "./skeleton/TodoPanel.js";
import { installStopShortcut } from "./stop-shortcut.js";
import { TRAJECTORY_VIEW_ID, resolveActiveView } from "./view-selection.js";
import { createViewPins } from "./view-pins.js";
import { en, ja, es, fr, de, ru, pt, NS, zh } from "./locales.js";
import { CONVERSATION_SETTINGS_NAMESPACE } from "../submission-settings.js";
/**
 * Services required by the Conversation plugin. `uiSession:sessionStatus` provides the `useSessionStatus` hook the
 * Conversation shell renders with, and `uiResponsive` provides the input bar's `useMobile`, so the plugin unloads and
 * reloads with them.
 */
export const inject = [
    'slots', 'sessions', 'fileUpload', 'uiSession', 'uiSession:sessionStatus', 'uiWorkspace', 'locale', 'configForms',
    'uiResponsive',
];
// Stable no-session sources keep the renderer's observable-hook cache and
// hook order unchanged across current-Session transitions.
const ABSENT_NOTICES = {
    getSnapshot: () => null,
    subscribe: () => () => { },
};
const ABSENT_BLOCK = {
    getSnapshot: () => undefined,
    subscribe: () => () => { },
};
const EMPTY_LEXICON = new Map();
const ABSENT_LEXICON = {
    getSnapshot: () => EMPTY_LEXICON,
    subscribe: () => () => { },
};
const ABSENT_MENU_LAUNCHER = {
    getSnapshot: () => null,
    subscribe: () => () => { },
};
const EMPTY_FILE_UPLOADS = {};
const ABSENT_FILE_UPLOADS = {
    getSnapshot: () => EMPTY_FILE_UPLOADS,
    subscribe: () => () => { },
};
/** The shell-installed bridge, when this document runs inside the Desktop application. */
function hostPathBridge() {
    return globalThis.__DSH_HOST_PATHS__;
}
/** Resolve the session-scoped Conversation action face, failing loud. */
function scopedConversation(sessions, id) {
    const scoped = sessions.scope(id);
    if (scoped === undefined)
        throw new Error(`ui-conversation: session "${id}" resolved no scope`);
    const conversation = scoped.get('conversation');
    if (conversation === undefined) {
        throw new Error('ui-conversation: conversation service unavailable through the session scope');
    }
    return conversation;
}
/** Resolve package-internal attachment operations from the public service. */
function concreteConversation(ctx) {
    const conversation = ctx.get('conversation');
    if (conversation === undefined)
        throw new Error('ui-conversation: conversation service unavailable');
    return conversation;
}
/**
 * Mount the Conversation core and target-neutral presentation.
 * @param ctx - Client root context.
 * @param config - Host-synced live configuration.
 */
export function apply(ctx, config) {
    const sessions = ctx.sessions;
    const slots = ctx.slots;
    const fileUploadLimit = config.maxConcurrentFileUploads;
    const workspaceNavigation = ctx.get('uiWorkspace');
    const uiConversation = new UiConversation(ctx, sessions);
    uiConversation.userText.register(sessionReferenceRule);
    uiConversation.userText.register(collapseWhitespaceRule);
    uiConversation.userText.register(trimWhitespaceRule);
    slots.registerFactory({
        name: 'conversation.user.text',
        scope: 'session',
        inline: true,
        children: {
            'conversation.user.text.node': { kind: 'keyed', scope: 'session', inline: true },
        },
        inject: () => ({
            hooks: {
                userTextRevision: {
                    getSnapshot: () => uiConversation.userText.getSnapshot(),
                    subscribe: listener => uiConversation.userText.subscribe(listener),
                },
            },
            createUserTextEvaluator: () => uiConversation.userText.createEvaluator(),
            reportTransformFailure: (error) => { console.error('[ui-conversation] user-text transformation failed:', error); },
        }),
    }, UserText);
    slots.inject('conversation.user.text.node', function* () {
        yield slots.register({ name: 'conversation.user.text.node', key: 'text', priority: 100 }, PlainUserText);
        yield slots.register({ name: 'conversation.user.text.node', key: 'session', priority: 100 }, SessionReference);
    });
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-conversation: dictionaries');
    const t = ctx.locale.bind(NS);
    const conversationStore = createConversationStore();
    const submissionPolicy = new ComposerSubmissionPolicy(ctx.configForms.get(CONVERSATION_SETTINGS_NAMESPACE));
    ctx.effect(() => () => { submissionPolicy.dispose(); });
    ctx.slots.inject('settings.general.group.interaction.item', () => ctx.slots.register({
        name: 'settings.general.group.interaction.item',
        id: 'composer-enter',
        order: 0,
        locale: NS,
        inject: () => ({
            hooks: { busyEnter: submissionPolicy.busyEnter },
            setBusyEnter: (behavior) => { submissionPolicy.setBusyEnter(behavior); },
        }),
    }, EnterBehaviorRow));
    const viewTabs = () => {
        const tabs = [];
        for (const entry of slots.entries('conversation.view')) {
            /* v8 ignore next -- list registration validates id at load. */
            if (entry.options.id === undefined)
                continue;
            if (!ctx.configForms.developerTools.enabled.getSnapshot() && entry.options.id === TRAJECTORY_VIEW_ID)
                continue;
            tabs.push({
                id: entry.options.id,
                label: resolveSlotLabel(entry.options.label) ?? entry.options.id,
            });
        }
        return tabs;
    };
    const activateView = (sessionId, preferred) => {
        const active = resolveActiveView(viewTabs(), preferred);
        if (active !== undefined)
            uiConversation.binding(sessionId).activate(active.id);
    };
    const restoreView = (sessionId) => {
        activateView(sessionId, readConversationViewPreference(sessionId));
    };
    const conversationViews = createSnapshotStore(viewTabs());
    const viewPins = createViewPins();
    const viewActions = {
        getSnapshot: () => slots.entriesOfSlot('conversation.session.header.views.actions').length > 0,
        subscribe: (listener) => slots.subscribe('conversation.session.header.views.actions', listener),
    };
    const bindings = new Set();
    const trackedBindings = new WeakSet();
    const trackBinding = (binding) => {
        if (trackedBindings.has(binding))
            return;
        trackedBindings.add(binding);
        bindings.add(binding);
        binding.ctx.effect(() => () => { bindings.delete(binding); }, 'ui-conversation: active Provider binding');
    };
    const refreshViews = () => {
        const current = conversationViews.getSnapshot();
        const next = viewTabs();
        const unchanged = current.length === next.length
            && current.every((tab, index) => {
                const candidate = next.at(index);
                return candidate !== undefined && tab.id === candidate.id && tab.label === candidate.label;
            });
        if (!unchanged)
            conversationViews.set(next);
        for (const binding of bindings)
            restoreView(binding.sessionId);
    };
    ctx.effect(() => {
        const disposeViews = slots.subscribe('conversation.view', refreshViews);
        const disposeLocale = ctx.locale.subscribe(refreshViews);
        const disposeDeveloperTools = ctx.configForms.developerTools.enabled.subscribe(refreshViews);
        return () => {
            disposeDeveloperTools();
            disposeLocale();
            disposeViews();
        };
    }, 'ui-conversation: View selection');
    const stop = (sessionId) => {
        scopedConversation(sessions, sessionId).cancel().catch((_error) => {
            // Stop failure is published through Session promptError.
        });
    };
    const stopShortcut = createSnapshotStore([]);
    ctx.inject(['shortcuts'], (scope) => {
        const fixedInputs = [
            { id: 'fixed.send', label: () => t('input.send'), keys: ['Enter'],
                bindings: [{ code: 'Enter', modifiers: [] }], group: 'input' },
            { id: 'fixed.newline', label: () => t('shortcut.newline'),
                keys: scope.shortcuts.describeBinding({ code: 'Enter', modifiers: ['shift'] }).keys,
                bindings: [{ code: 'Enter', modifiers: ['shift'] }], group: 'input' },
            { id: 'fixed.complementary', label: () => t('shortcut.complementary'),
                keys: scope.shortcuts.describeBinding({ code: 'Enter', modifiers: ['primary'] }).keys,
                bindings: [{ code: 'Enter', modifiers: ['control'] }, { code: 'Enter', modifiers: ['meta'] }], group: 'input' },
            { id: 'fixed.slash', label: () => t('shortcut.slash'), keys: ['/'],
                bindings: [{ code: 'Slash', modifiers: [] }], group: 'input' },
            { id: 'fixed.mention', label: () => t('shortcut.mention'), keys: ['@'],
                bindings: [{ code: 'Digit2', modifiers: ['shift'] }], group: 'input' },
        ];
        for (const command of fixedInputs) {
            scope.effect(() => scope.shortcuts.registerFixed(command), `ui-conversation: ${command.id}`);
        }
        scope.effect(() => installStopShortcut(scope.shortcuts, sessions, binding => uiConversation.binding(binding).openTurn, ctx.uiSession, stop), 'ui-conversation: fixed stop input');
        scope.effect(() => {
            const command = {
                id: 'response.stop', label: () => t('input.stop'), keys: ['Esc', 'Esc'], bindings: [{ code: 'Escape', modifiers: [] }], group: 'input',
            };
            const dispose = scope.shortcuts.registerFixed(command);
            stopShortcut.set(command.keys);
            return () => { stopShortcut.set([]); dispose(); };
        }, 'ui-conversation: fixed stop reference');
    });
    const inputHub = new InputHub(ctx, t);
    const composerBlocks = new ComposerBlockRegistry();
    ctx.inject(['commandUi'], (scope) => {
        const commands = scope.get('commandUi');
        scope.effect(() => commands.register({
            name: 'file',
            label: () => t('input.file'),
            icon: IconPaperclipOutlineRegular,
            available: session => inputHub.canPickFiles(session.sessionId),
            ui: { kind: 'action', run: (session) => { inputHub.pickFiles(session.sessionId); } },
        }), 'ui-conversation: File action');
    });
    // Conversation assembly and input share the Session binding lifecycle. The
    // source roster is installed before any consuming Slot entry.
    ctx.uiSession.provide({
        hooks: ['conversation', 'input'],
        props: ['inputActions'],
        resolve: (binding) => {
            trackBinding(binding);
            const shell = inputHub.shellFor(binding);
            const conversation = uiConversation.binding(binding);
            restoreView(binding.sessionId);
            return {
                hooks: {
                    conversation: conversation.snapshot,
                    input: shell.state,
                },
                props: { inputActions: shell.actions },
            };
        },
    });
    const shellInjected = {
        openWorkspace: (workspaceId, adopt) => workspaceNavigation.openWorkspace(workspaceId, adopt),
    };
    const registerConversationRoot = () => slots.register({
        name: 'main.conversation',
        children: {
            'conversation.header': { kind: 'single', scope: 'session-maybe' },
        },
    }, ConversationRoot);
    // One source for every occurrence: the workspace control renders the mark list only while it holds an entry, so
    // a composition without one keeps the control's markup.
    const workspaceMark = {
        getSnapshot: () => slots.entries('conversation.hero.workspace.mark').length > 0,
        subscribe: listener => slots.subscribe('conversation.hero.workspace.mark', listener),
    };
    const registerConversationContent = () => slots.registerFactory({
        name: 'conversation.content',
        scope: 'session-maybe',
        locale: NS,
        children: {
            'conversation.session': { kind: 'single', scope: 'session' },
            'conversation.composer': { kind: 'chain', scope: 'session' },
            'conversation.composer.bar': { kind: 'single', scope: 'session-maybe' },
            'conversation.input.dock': { kind: 'list', scope: 'session' },
            'conversation.hero.frame': { kind: 'hoc', scope: 'root' },
            'conversation.hero.brand.mark': { kind: 'single', scope: 'root' },
            'conversation.hero.headline': { kind: 'hoc', scope: 'root', inline: true },
            'conversation.hero.workspace': { kind: 'single', scope: 'root' },
            'conversation.hero.workspace.mark': { kind: 'list', scope: 'session', inline: true },
            'conversation.hero.agentPreset': { kind: 'single', scope: 'session-maybe' },
            'conversation.hero.options': { kind: 'list', scope: 'session' },
        },
        slots: {
            views: { scope: 'session' },
            widthControls: { scope: 'root' },
        },
        inject: (sessionId) => ({
            hooks: {
                composerBlock: sessionId === undefined ? ABSENT_BLOCK : composerBlocks.storeFor(sessionId),
                workspaceMark,
            },
            moveDraft: (nextId) => {
                if (sessionId !== undefined && nextId !== sessionId) {
                    const from = inputHub.shell(sessionId);
                    // A draft with a submission in flight stays with the Session that is admitting it.
                    if (from.snapshot.phase !== 'plain' && from.snapshot.phase !== 'claimed')
                        return;
                    const draft = from.draftSnapshot;
                    const attachmentIds = from.snapshot.attachmentIds;
                    const next = inputHub.shell(nextId);
                    if (attachmentIds.length === 0 || next.addAttachments(attachmentIds)) {
                        const binding = sessions.binding(nextId);
                        if (binding === undefined) {
                            throw new Error(`ui-conversation: session "${nextId}" resolved no binding`);
                        }
                        // The same rule as intake: only an ordinary Session stages image uploads.
                        const ordinary = binding.session.getSnapshot().subagent === null;
                        concreteConversation(ctx).rebindDraftFiles(nextId, attachmentIds, ordinary);
                        if (draft.text !== '') {
                            next.setDraft(draft);
                            from.setDraft('');
                        }
                        if (attachmentIds.length > 0) {
                            for (const id of attachmentIds)
                                from.removeAttachment(id);
                        }
                    }
                }
            },
        }),
    }, ConversationContent);
    const registerConversationSession = () => slots.register({
        name: 'conversation.session',
        children: {
            'conversation.view': { kind: 'list', scope: 'session' },
        },
        store: conversationStore,
        inject: (sessionId, actions) => {
            const openView = (view, focus) => {
                if (!viewTabs().some(tab => tab.id === view))
                    return;
                const definition = uiConversation.views.entries().find(entry => entry.target === view);
                if (definition?.accepts?.includes(focus.kind) !== true)
                    return;
                activateView(sessionId, view);
                actions.openView(view, focus);
            };
            const inspectionTarget = (kind) => uiConversation.views.entries().find(definition => definition.accepts?.includes(kind) === true
                && conversationViews.getSnapshot().some(view => view.id === definition.target));
            const inspect = (focus) => {
                const target = inspectionTarget(focus.kind);
                if (target !== undefined)
                    openView(target.target, focus);
            };
            const inspectCall = (callId) => { inspect({ kind: 'tool-call', callId }); };
            const inspectRequest = (turn, step) => { inspect({ kind: 'request', turn, step }); };
            const subscribeInspection = (listener) => {
                const disposeViews = conversationViews.subscribe(listener);
                const disposeDefinitions = uiConversation.views.subscribe(listener);
                return () => { disposeViews(); disposeDefinitions(); };
            };
            return {
                hooks: {
                    conversationViews,
                    inspectCall: {
                        getSnapshot: () => inspectionTarget('tool-call') === undefined ? undefined : inspectCall,
                        subscribe: subscribeInspection,
                    },
                    inspectRequest: {
                        getSnapshot: () => inspectionTarget('request') === undefined ? undefined : inspectRequest,
                        subscribe: subscribeInspection,
                    },
                },
                bindDraftPersistence: write => inputHub.shell(sessionId).bindDraftPersistence(write),
                openView,
            };
        },
    }, ConversationSession);
    const registerHeader = () => slots.register({
        name: 'conversation.header',
        children: {
            'conversation.header.leading': { kind: 'single', scope: 'root' },
            'conversation.session.header': { kind: 'single', scope: 'session' },
        },
    }, ConversationHeader);
    const registerSessionHeader = () => slots.register({
        name: 'conversation.session.header',
        locale: NS,
        children: {
            'conversation.session.header.lineage': { kind: 'single', scope: 'session' },
            'conversation.session.header.actions': { kind: 'list', scope: 'session' },
            'conversation.session.header.utilities': { kind: 'list', scope: 'session' },
            'conversation.session.header.corner': { kind: 'single', scope: 'session' },
            'conversation.session.header.views.actions': { kind: 'list', scope: 'root' },
        },
        store: conversationStore,
        inject: (sessionId, actions) => ({
            hooks: { conversationViews, entryPins: viewPins.unpinned, entryActions: viewActions },
            setPinned: viewPins.setPinned,
            open: (id) => { workspaceNavigation.openSession(id); },
            selectView: (view) => {
                activateView(sessionId, view);
                actions.setView(view);
            },
        }),
    }, ConversationSessionHeader);
    const fileIntake = createComposerFileIntake();
    const registerComposerBar = () => slots.register({
        name: 'conversation.composer.bar',
        locale: NS,
        children: inputBarChildren,
        inject: (sessionId) => {
            if (sessionId === undefined) {
                return {
                    registerFileIntake: fileIntake,
                    keyboard: undefined,
                    addFiles: undefined,
                    removeAttachment: undefined,
                    resolveDraftAttachments: undefined,
                    retryFileUpload: undefined,
                    toggleCommandMenu: undefined,
                    stop: undefined,
                    retry: undefined,
                    resumeQueue: undefined,
                    hooks: {
                        stopShortcut,
                        busyEnter: submissionPolicy.busyEnter,
                        fileUploads: ABSENT_FILE_UPLOADS,
                        notices: ABSENT_NOTICES,
                        lexicon: ABSENT_LEXICON,
                        menuLauncher: ABSENT_MENU_LAUNCHER,
                    },
                };
            }
            const conversation = concreteConversation(ctx);
            const shell = inputHub.shell(sessionId);
            const inputTriggers = inputHub.inputTriggers(sessionId);
            const bridge = hostPathBridge();
            return {
                registerFileIntake: fileIntake,
                keyboard: shell,
                addFiles: (files, directories = new Set()) => {
                    if (sessions.binding(sessionId) === undefined)
                        return t('file.sessionUnavailable');
                    const { phase } = shell.snapshot;
                    if (phase === 'adjudicating' || phase === 'submitting' || phase === 'sending') {
                        return t('attachment.dropBlocked');
                    }
                    const uploads = [];
                    const references = [];
                    for (const file of files) {
                        const directory = directories.has(file);
                        if (bridge === undefined && directory)
                            return t('attachment.directoryDesktopOnly');
                        const path = bridge?.pathFor(file) ?? '';
                        if (directory && path === '')
                            return t('attachment.pathUnavailable');
                        if (path === '' || (!directory && isImageMediaType(file.type))) {
                            uploads.push(file);
                            continue;
                        }
                        // The dropped path stays absolute, so the sent text names the same file after the Session's directory moves.
                        // A completed directory chip needs closed quotes; the directory grammar keeps them open for drill.
                        const mention = formatFileMention({ path: directory ? `${path}/` : path, kind: 'file' }, false);
                        if (mention === undefined)
                            return t('attachment.pathUnsupported');
                        const label = workspaceTitleOf(path) || file.name;
                        references.push({
                            source: 'reference', ref: mention, label: directory ? `${label}/` : label,
                            appearance: directory ? 'folder' : 'file', clipboardText: mention,
                        });
                    }
                    try {
                        // The Host stages uploads for ordinary Sessions only; a subagent continuation's images travel inline.
                        const ordinary = sessions.binding(sessionId)?.session.getSnapshot().subagent === null;
                        const drafts = conversation.createDrafts(sessionId, uploads, ordinary);
                        if (!shell.addFiles(references, drafts.map(draft => draft.id))) {
                            conversation.releaseDraftAttachments(drafts);
                            return t('attachment.dropBlocked');
                        }
                        return null;
                    }
                    catch (error) {
                        if (error instanceof UnsupportedImageMediaTypeError)
                            return t('image.unsupportedType');
                        return error instanceof Error ? error.message : String(error);
                    }
                },
                removeAttachment: (id) => {
                    if (shell.removeAttachment(id))
                        conversation.releaseDraftAttachment(id);
                },
                resolveDraftAttachments: ids => conversation.resolveDraftAttachments(ids),
                retryFileUpload: (id) => {
                    if (sessions.binding(sessionId) !== undefined)
                        conversation.retryFileUpload(sessionId, id);
                },
                toggleCommandMenu: inputTriggers === undefined
                    ? undefined
                    : (selection) => {
                        shell.dismissPopup();
                        const snapshot = shell.snapshot;
                        inputTriggers.toggleSource('command', {
                            trigger: '/',
                            query: '',
                            quoted: false,
                            position: snapshot.draft.slice(0, selection.start).trim() === '' ? 'leading' : 'inline',
                            span: { ...selection, draftRev: snapshot.draftRev },
                        });
                    },
                stop: () => { stop(sessionId); },
                retry: (failureSeq) => { inputHub.retry(sessionId, failureSeq); },
                resumeQueue: () => scopedConversation(sessions, sessionId).resumeQueue(),
                hooks: {
                    stopShortcut,
                    busyEnter: submissionPolicy.busyEnter,
                    fileUploads: conversation.fileUploads,
                    notices: shell.notices,
                    lexicon: shell.lexicon,
                    menuLauncher: inputTriggers?.launcher ?? ABSENT_MENU_LAUNCHER,
                },
            };
        },
    }, InputBar);
    slots.inject('main', function* () {
        yield slots.register({
            name: 'main',
            key: 'conversation',
            children: { 'main.conversation': { kind: 'single', scope: 'session-maybe', inject: shellInjected } },
        }, ConversationPanel);
        yield registerConversationRoot();
        yield registerConversationContent();
        yield registerConversationSession();
        yield registerHeader();
        yield registerSessionHeader();
        yield registerComposerBar();
    });
    ctx.plugin(ConversationController, {
        input: inputHub,
        blocks: composerBlocks,
        maxConcurrentFileUploads: fileUploadLimit,
    });
    ctx.plugin(todoDockEntry);
    ctx.plugin(queueDockEntry);
}
//# sourceMappingURL=apply.js.map