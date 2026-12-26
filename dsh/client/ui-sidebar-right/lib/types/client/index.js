import { IconCloseOutlineRegular, isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { IconFolderOpenRegular, IconTerminalOutlineRegular, IconGlobeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { TabMenuContent } from './shell/TabMenuContent.js';
import { observeSidebarFocus } from './focus.js';
import { registerSidebarShortcuts } from './shortcuts.js';
import { GuideBody } from './tabs/guide/GuideBody.js';
import { GuideTitle } from './tabs/guide/GuideTitle.js';
import { ExpandButton } from './shell/ExpandButton.js';
import { RightbarSeat } from './shell/SidebarRight.js';
import { closeWithPaneFocus, openWithPaneFocus } from './shell/close-focus.js';
import { RightbarRoot } from './shell/RightbarRoot.js';
import { StartLauncherButton } from './shell/StartLauncherButton.js';
import { installIdeRightbarBridge } from './shell/ide-rightbar-bridge.js';
import { SidebarSessionViews } from './session-views.js';
import { createSidebarRightController } from './service.js';
import { SidebarRightTabRegistry } from './tab-registry.js';
import { createSidebarRightStore } from './stores.js';
import { en, ja, es, fr, de, ru, pt, zh } from './locales.js';
import { GUIDE_ID, guideDefinition } from './tabs/guide/definition.js';
import { createGuidePins } from './tabs/guide/guide-pins.js';
import { guideTabInfoFactory, tabInfoFactory } from './tab-info.js';
import { defaultSeed } from './contract/seed.js';
/** This package's copy namespace. */
const NS = 'sidebarRight';
/**
 * Required browser services: the slot registry, the frame's panel actions, copy, the resource model, and the
 * `uiResponsive` owner of the expand button's `useMobile` prop.
 */
export const inject = ['contextMenus', 'slots', 'layout', 'locale', 'resources', 'sessions', 'uiSession', 'shortcuts', 'uiResponsive'];
/**
 * Client plugin body: provide the registry and the navigation face, register the
 * panel seat and the rail seat over one store with their extension children, and
 * register the guide type through the same public two-stage path any other type
 * uses.
 * @param ctx - client root context carrying the slot registry, the frame's face, and copy.
 */
export function apply(ctx) {
    // The registry and the face it backs are built here, at apply's top level,
    // and never inside an effect. A registry other packages register into cannot
    // have an effect-internal scope as its host: `register()` adds an effect to
    // this fiber, and doing that from another plugin's apply while the effect is
    // still the active scope stalls browser boot with no error at all. The
    // template this follows (ui-conversation's definition registry) is built at
    // its own apply top level for the same reason.
    const t = ctx.locale.bind(NS);
    const tabs = new SidebarRightTabRegistry(ctx);
    const views = new SidebarSessionViews(ctx.sessions);
    ctx.effect(() => {
        const current = ctx.uiSession.adapter.current;
        const sync = () => { views.select(current.getSnapshot().key); };
        const unsubscribe = current.subscribe(sync);
        sync();
        return () => { unsubscribe(); views.dispose(); };
    }, 'ui-sidebar-right: retained Session views');
    const layout = ctx.layout;
    const ide = isDshIdeShell();
    // The automatic fullscreen rule as the right column last rendered it: the
    // frame hands the column its width as an owner prop at every width, with or
    // without a Session. It reads false until the column's first render.
    let autoFullscreen = false;
    const { controller, adopt, forget, show, measure, recorded } = createSidebarRightController(tabs, (address, signal) => { ctx.resources.pin(address, signal); }, {
        autoFullscreen: () => autoFullscreen,
        openWithFocus: (sessionId, open) => { openWithPaneFocus(document, sessionId, open); },
        closeWithFocus: (sessionId, paneId, close) => { closeWithPaneFocus(document, sessionId, paneId, close); },
    }, (sessionId, untilMount) => views.retain(sessionId, untilMount));
    ctx.effect(() => ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
        name: 'contextMenu.icon', key: 'sidebar.close',
    }, IconCloseOutlineRegular)), 'sidebar: menu icon');
    ctx.effect(() => ctx.contextMenus.register({
        id: 'sidebar.close', target: 'tab', order: 100,
        resolve: ({ sessionId, paneId, tab }) => {
            const tabId = tab.id;
            const tabs = controller.menuTabs(sessionId, paneId, tabId);
            if (!tabs.close && tabs.all.length === 0)
                return [];
            const closeMany = (ids) => {
                for (const id of ids) {
                    if (controller.menuTabs(sessionId, paneId, tabId).all.includes(id))
                        controller.closeIn(sessionId, id);
                }
            };
            return [
                { id: 'close', commandId: 'page.close', icon: { key: 'sidebar.close' }, label: t('menu.close'), disabled: !tabs.close, run: () => { if (controller.menuTabs(sessionId, paneId, tabId).close)
                        controller.closeIn(sessionId, tabId); } },
                { id: 'others', label: t('menu.closeOthers'), disabled: tabs.all.length === 0, run: () => { closeMany(tabs.all); } },
                ...tabs.right.length === 0 ? [] : [{ id: 'right', label: t('menu.closeRight'), run: () => { closeMany(tabs.right); } }],
            ];
        },
    }), 'sidebar: menu actions');
    ctx.effect(() => ctx.slots.inject('contextMenu.content', () => ctx.slots.register({
        name: 'contextMenu.content', key: 'tab',
        children: { 'sidebar.right.tab.menu.item': { kind: 'list', scope: 'session' } },
        inject: () => ({ hooks: { views: views.source } }),
    }, TabMenuContent)), 'sidebar: menu extensions');
    // Publish the selected Session's panel state before React restores its reading position. Install the
    // new column widths without animation. Report no panel if its registration has retired.
    ctx.effect(() => {
        const drawn = (name) => ctx.slots.entries(name).length === 0 || ctx.slots.entriesOfSlot(name).length > 0;
        const present = (sessionId) => {
            if (!show(sessionId))
                return;
            const arriving = sessionId !== undefined && drawn('rightbar') && drawn('rightbar.session') ? recorded(sessionId) : undefined;
            if (arriving?.expanded === true)
                layout.openRightbar(!autoFullscreen, autoFullscreen || arriving.mode === 'fullscreen', true);
            else
                layout.closeRightbar(true);
        };
        const sync = () => {
            const selected = views.source.getSnapshot().find(view => view.selected);
            present(layout.panelInfo.getSnapshot().activePanelId === null ? selected?.sessionId : undefined);
        };
        const unsubscribeViews = views.source.subscribe(sync);
        const unsubscribePanel = layout.panelInfo.subscribe(sync);
        sync();
        return () => {
            unsubscribeViews();
            unsubscribePanel();
            present(undefined);
        };
    }, 'ui-sidebar-right: on-screen Session');
    const disposeRegistry = ctx.reflect.provide('sidebarRightTabs', tabs);
    const disposeService = ctx.reflect.provide('sidebarRight', controller);
    // Registered first, so it tears down last: the faces outlive every seat and
    // type that reaches for them. provide()'s disposer settles asynchronously;
    // teardown is synchronous fire-and-forget, matching ui-layout's root entry.
    // Unloading aborts every tab occurrence, which releases every pin.
    ctx.effect(() => () => {
        controller.tabDomain.dispose();
        void disposeService();
        void disposeRegistry();
    }, 'ui-sidebar-right: service faces');
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-sidebar-right: dictionaries');
    ctx.effect(() => registerSidebarShortcuts(ctx.shortcuts, controller, t, () => {
        void ctx.shortcuts.closeWindow().catch((error) => { console.error('Window close failed', error); });
    }), 'ui-sidebar-right: shortcuts');
    if (typeof document !== 'undefined')
        ctx.effect(() => observeSidebarFocus(document), 'ui-sidebar-right: focus');
    ctx.effect(() => {
        const handle = createSidebarRightStore(() => defaultSeed(tabs));
        let adoptedStore;
        let storeListeners;
        const notifyStores = () => { storeListeners?.(); };
        // Each Session Context generation owns one Store. Background tab actions
        // use the latest adoption for that Session.
        const adoptions = new Map();
        const store = {
            ...handle,
            create: (scopeKey) => {
                const instance = handle.create(scopeKey);
                if (scopeKey !== undefined) {
                    const sessionId = scopeKey;
                    adoptions.get(sessionId)?.();
                    adoptions.set(sessionId, adopt(sessionId, instance));
                    adoptedStore = instance;
                    notifyStores();
                }
                return { ...instance, clearPersisted() {
                        instance.clearPersisted();
                        if (scopeKey !== undefined)
                            forget(scopeKey);
                    } };
            },
        };
        const disposeBridge = installIdeRightbarBridge({ ide, controller, tabs, stores: {
                getSnapshot: () => adoptedStore,
                subscribe: listener => { storeListeners = listener; return () => { if (storeListeners === listener)
                    storeListeners = undefined; }; },
            } });
        const injected = {
            // Only the on-screen Session's seat reports to the frame. A seat that leaves with its Session
            // reports after the registration has presented the next one, and that report is dropped.
            syncPresentation(sessionId, { shown, track, fullscreen }) {
                if (controller.mounted.getSnapshot() !== sessionId)
                    return;
                if (shown)
                    layout.openRightbar(track, fullscreen);
                else
                    layout.closeRightbar();
            },
            splitPane: (paneId) => { controller.split(paneId); },
            toggleFullscreen: () => { const target = controller.commandTarget(); if (target !== undefined)
                controller.toggleFullscreen(target); },
            openTab: (kind, options) => { controller.openTab(kind, options); },
        };
        const tabTypes = { subscribe: (listener) => tabs.subscribe(listener), getSnapshot: () => tabs.entries() };
        const disposeTypes = [tabs.register(guideDefinition(t))];
        const disposeSeat = ctx.slots.inject('rightbar', function* () {
            yield ctx.slots.register({
                name: 'rightbar',
                children: { 'rightbar.session': { kind: 'single', scope: 'session' } },
                inject: () => ({
                    hooks: { views: views.source },
                    mountView: reference => views.mount(reference),
                    reportAutoFullscreen: (value) => { autoFullscreen = value; },
                }),
            }, RightbarRoot);
            yield ctx.slots.register({
                name: 'rightbar.session',
                locale: NS,
                children: {
                    'sidebar.right.pane.tab': { kind: 'keyed', scope: 'session', inject: { hooks: { tabInfo: tabInfoFactory } } },
                    'sidebar.right.pane.tab.title': { kind: 'keyed', scope: 'session', inject: { hooks: { tabInfo: tabInfoFactory } } },
                },
                store,
                inject: (sessionId) => ({
                    ...injected,
                    dropOutside: (tabId, x, y) => ctx.bail('sidebar-right/drop-outside', sessionId, tabId, x, y) === true,
                    hooks: {
                        contextMenuTarget: ctx.contextMenus.active, shortcuts: ctx.shortcuts.catalog, tabTypes, flash: controller.flashOf(sessionId),
                    },
                    measureRoom: (canSplitPane) => { measure(sessionId, canSplitPane); },
                    closeTab: (tabId) => {
                        try {
                            controller.closeIn(sessionId, tabId);
                        }
                        catch (error) {
                            console.error('Sidebar tab close failed:', error);
                        }
                    },
                    keyedHooks: { tabNavigation: key => controller.tabDomain.occurrence(sessionId, { id: key }).navigation },
                    occurrence: tab => controller.tabDomain.occurrence(sessionId, tab),
                }),
            }, RightbarSeat);
        });
        const disposeExpand = ctx.slots.inject('conversation.session.header.corner', () => ctx.slots.register({
            name: 'conversation.session.header.corner',
            locale: NS,
            inject: () => ({
                toggleSidebar: () => { layout.toggleSidebar(); },
                hooks: { shortcuts: ctx.shortcuts.catalog, sidebarCollapsed: layout.sidebarCollapsed },
            }),
        }, ExpandButton));
        // Stage two for the guide: it declares the chain child it hosts and reads
        // the registry's entry boxes, which an ordinary type has no reason to do.
        const guidePins = createGuidePins();
        const guideInjected = {
            hooks: {
                shortcuts: ctx.shortcuts.catalog,
                guideEntries: { subscribe: listener => tabs.subscribe(listener), getSnapshot: () => tabs.guide() },
                entryPins: guidePins.unpinned,
                entryActions: {
                    getSnapshot: () => ctx.slots.entriesOfSlot('sidebar.right.tab.guide.actions').length > 0,
                    subscribe: listener => ctx.slots.subscribe('sidebar.right.tab.guide.actions', listener),
                },
            },
            setPinned: guidePins.setPinned,
        };
        const guideInjectedForLauncher = {
            openTab: (kind, options) => { controller.openTab(kind, options); },
        };
        const disposeStart = ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
            name: 'conversation.session.header.utilities',
            id: 'sidebar-right-start-launcher',
            order: 0,
            locale: NS,
            inject: () => guideInjectedForLauncher,
        }, StartLauncherButton));
        const disposeGuide = ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: GUIDE_ID,
            locale: NS,
            children: {
                'sidebar.right.tab.guide.actions': { kind: 'list', scope: 'root' },
                'sidebar.right.tab.guide.entry': {
                    kind: 'keyed', scope: 'session', inject: { hooks: { tabInfo: guideTabInfoFactory } },
                },
                'sidebar.right.tab.guide': {
                    kind: 'chain', scope: 'session', inject: { hooks: { tabInfo: guideTabInfoFactory } },
                },
            },
            inject: () => guideInjected,
        }, GuideBody));
        if (ide) {
            const ideGuideEntries = [
                { id: 'ide/files', kind: 'files', order: 10, title: () => t('tab.files.title'), icon: IconFolderOpenRegular },
                { id: 'ide/terminal', kind: 'terminal', order: 20, title: () => t('tab.terminal.title'), icon: IconTerminalOutlineRegular },
                { id: 'ide/browser', kind: 'browser', order: 30, title: () => t('tab.browser.title'), icon: IconGlobeOutlineRegular },
            ];
            ctx.effect(() => tabs.register({
                id: '@deepseek-ai/dsh-client-ui-sidebar-right/ide-guide-entries',
                kind: 'guide-entry',
                priority: 'builtin',
                title: () => t('tab.guide.title'),
                guide: ideGuideEntries,
            }), 'ui-sidebar-right: IDE start-page entries');
        }
        const disposeGuideTitle = ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: GUIDE_ID }, GuideTitle));
        return () => {
            disposeBridge();
            disposeGuideTitle();
            disposeGuide();
            disposeStart();
            disposeExpand();
            disposeSeat();
            for (const dispose of disposeTypes.reverse())
                dispose();
            for (const release of adoptions.values())
                release();
            adoptions.clear();
        };
    }, 'ui-sidebar-right: seats and shipped tab type');
}
//# sourceMappingURL=index.js.map