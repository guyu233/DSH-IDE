import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { SessionPanelActivityHub } from "./activities.js";
import { EnvironmentSection } from "./EnvironmentSection.js";
import { islandSource } from "./island.js";
import { PanelDetails } from "./PanelDetails.js";
import { PanelFold } from "./PanelFold.js";
import { ProjectEnvironmentRow } from "./ProjectEnvironmentRow.js";
import { ProjectRow } from "./ProjectRow.js";
import { SessionPanel } from "./SessionPanel.js";
import { SessionPanelToggle } from "./SessionPanelToggle.js";
import { ENVIRONMENT_SECTION_ID, sectionSource } from "./sections.js";
import { SessionPanelState } from "./visibility.js";
import { de, en, es, fr, ja, NS, pt, ru, zh } from "./locales.js";
/** The environments of a composition without a Workspace Controller client; one array, so the store's value keeps its identity. */
const NO_ENVIRONMENTS = [];
/** No folder is known to be unavailable; one set, so the store's value keeps its identity. */
const NO_DIRECTORIES = new Set();
/**
 * Required services: the slot registry, dictionaries, the Host facts of the Remote carrier, and the `uiResponsive`
 * owner of the panel's `useMediaQuery` prop.
 */
export const inject = ['slots', 'locale', 'remote', 'uiResponsive'];
/**
 * Client plugin body: register the dictionaries, provide `sessionPanelActivities`,
 * and register the fold control and row details Factories, the header toggle,
 * the panel, and the Environment section with its main folder row and, once
 * the `uiWorkspace` service is available, its environment row.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-session-panel: dictionaries');
    const t = ctx.locale.bind(NS);
    const state = new SessionPanelState();
    ctx.effect(() => () => { state.dispose(); }, 'ui-session-panel: overlay follower and dock probes');
    const activities = new SessionPanelActivityHub();
    const sections = sectionSource(ctx, activities.registeredActivities);
    const island = islandSource(activities, sections);
    const disposeActivities = ctx.reflect.provide('sessionPanelActivities', activities);
    ctx.effect(() => () => {
        void disposeActivities();
        activities.dispose();
    }, 'ui-session-panel: session activities');
    const host = {
        getSnapshot: () => ctx.remote.$host,
        subscribe: listener => ctx.on('connection/reset', listener),
    };
    // The Workspace Controller client delivers the saved environments and the folders its checks found unavailable.
    // Without that service both stores stay empty and the folder row names the main folder alone.
    const environments = createSnapshotStore(NO_ENVIRONMENTS);
    const unavailableDirectories = createSnapshotStore(NO_DIRECTORIES);
    ctx.inject(['workspaces'], (scope) => {
        /** Keep one store on the service's observable while the service is present, and empty it when the service leaves. */
        const mirror = (source, store, empty, label) => {
            const follow = () => { store.set(source.getSnapshot()); };
            follow();
            scope.effect(() => source.subscribe(follow), `ui-session-panel: ${label}`);
            scope.effect(() => () => { store.set(empty); }, `ui-session-panel: ${label} withdrawn`);
        };
        mirror(scope.workspaces.environments, environments, NO_ENVIRONMENTS, 'saved environments');
        mirror(scope.workspaces.unavailableDirectories, unavailableDirectories, NO_DIRECTORIES, 'unavailable folders');
    });
    ctx.slots.registerFactory({ name: 'conversation.session.panel.fold', scope: 'root' }, PanelFold);
    ctx.slots.registerFactory({ name: 'conversation.session.panel.details', scope: 'root' }, PanelDetails);
    ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities',
        id: 'session-panel',
        // The first utility: left of change requests, sharing, and the schedule catalog.
        order: -10,
        locale: NS,
        children: {
            'conversation.session.panel.activity.icon': { kind: 'keyed', scope: 'session', inline: true },
        },
        inject: () => ({
            hooks: { visibility: state.visibility, dockable: state.dockable, island },
            toggle: (sessionId) => { state.toggle(sessionId); },
            watchIsland: sessionId => activities.hold(sessionId),
        }),
    }, SessionPanelToggle));
    ctx.slots.inject('conversation.chat.aside', () => ctx.slots.register({
        name: 'conversation.chat.aside',
        locale: NS,
        children: {
            'conversation.session.panel.section': { kind: 'list', scope: 'session' },
            'conversation.session.panel.section.actions': { kind: 'keyed', scope: 'session' },
            'conversation.session.panel.activity.item.status': { kind: 'keyed', scope: 'session', inline: true },
            'conversation.session.panel.activity.item.details': { kind: 'keyed', scope: 'session' },
            'conversation.session.panel.activity.item.content': { kind: 'keyed', scope: 'session' },
            'conversation.session.panel.activity.item.actions': { kind: 'keyed', scope: 'session', inline: true },
        },
        inject: () => ({
            hooks: { visibility: state.visibility, sections, probes: state.probes, activityItems: activities.items },
            watchActivityItems: sessionId => activities.hold(sessionId),
            createProbeRef: (sessionId, probe) => state.createProbeRef(sessionId, probe),
            closeOverlay: (sessionId) => { state.closeOverlay(sessionId); },
            moveSection: (id, target, placement) => { sections.move(id, target, placement); },
        }),
    }, SessionPanel));
    ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
        name: 'conversation.session.panel.section',
        id: ENVIRONMENT_SECTION_ID,
        order: 0,
        label: () => t('section.environment'),
        children: {
            'conversation.session.panel.environment.row': { kind: 'list', scope: 'session' },
        },
    }, EnvironmentSection));
    ctx.slots.inject('conversation.session.panel.environment.row', () => ctx.slots.register({
        name: 'conversation.session.panel.environment.row',
        id: 'project',
        order: 0,
        locale: NS,
        inject: () => ({
            hooks: { host, environments, unavailableDirectories },
            checkFolders: (resources) => { void ctx.get('workspaces')?.checkResources(resources); },
        }),
    }, ProjectRow));
    // The environment row opens the Workspace UI's Edit workspace dialog, so it registers while that UI is loaded.
    ctx.inject(['uiWorkspace'], (scope) => {
        scope.slots.inject('conversation.session.panel.environment.row', () => scope.slots.register({
            name: 'conversation.session.panel.environment.row',
            id: 'environment',
            // Above the main folder row (0).
            order: -10,
            locale: NS,
            inject: () => ({
                editProject: (workspaceId) => { scope.uiWorkspace.editProject(workspaceId); },
            }),
        }, ProjectEnvironmentRow));
    });
}
//# sourceMappingURL=index.js.map