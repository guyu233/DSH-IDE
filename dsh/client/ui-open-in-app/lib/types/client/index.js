import { IconFolderOpenOutlineRegular, IconCopyOutlineRegular, IconPanelLeftOutlineRegular, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ContextMenuApplicationIcon, registerContextMenus } from "./context-menus.js";
import { selectSessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories';
import { OPEN_IN_APP_ICON_PREFIX_ROUTE } from '@deepseek-ai/dsh-host-open-in-app/shared';
import { OpenInAppController } from "./controller.js";
import { registerSessionOpenWith } from "./session-open-with.js";
import { OpenInAppAction } from "./OpenInAppAction.js";
import { OpenInAppPathController } from "./open-path.js";
import { OpenPathAction } from "./OpenPathAction.js";
import { FileRouteAction } from "./FileRouteAction.js";
import { OpenPathEmptyAction } from "./OpenPathEmptyAction.js";
import { en, ja, es, fr, de, ru, pt, NS, zh } from "./locales.js";
import { createOpenInAppToastSource, OpenInAppToast } from "./open-toast.js";
/** Required services: sessions, layout selection, the slot registry, copy, Remote calls, and shortcuts. */
export const inject = ['contextMenus', 'sidebarRight', 'sidebarRightTabs', 'sessions', 'slots', 'locale', 'remote', 'remote.desktopFiles', 'remote.workspaceFiles', 'shortcuts', 'layout'];
/**
 * Client plugin body: register dictionaries, workspace directory controls, and
 * document preview path controls.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    const controller = new OpenInAppController();
    void controller.load();
    const paths = new OpenInAppPathController(ctx.remote);
    ctx.effect(() => () => { paths.dispose(); }, 'open-in-app: association refreshes');
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'open-in-app: dictionaries');
    const t = ctx.locale.bind(NS);
    // Keep operation feedback visible after its initiating panel closes.
    const announcement = createOpenInAppToastSource();
    ctx.slots.inject('contextMenu.icon', function* () {
        for (const [key, Icon] of Object.entries({
            'open-in-app.reveal': IconFolderOpenOutlineRegular, 'open-in-app.copy': IconCopyOutlineRegular,
            'open-in-app.sidebar': IconPanelLeftOutlineRegular, 'open-in-app.float': IconRightUpOutlineRegular,
        }))
            yield ctx.slots.register({ name: 'contextMenu.icon', key }, Icon);
        yield ctx.slots.register({ name: 'contextMenu.icon', key: 'open-in-app.application' }, ContextMenuApplicationIcon);
    });
    registerContextMenus(ctx, paths, t, controller, announcement.report);
    registerSessionOpenWith(ctx, controller, t, announcement.report);
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'open-in-app.toast', locale: NS,
        inject: () => ({ hooks: announcement.hooks, dismiss: announcement.dismiss }),
    }, OpenInAppToast));
    const target = () => {
        if (ctx.layout.panelInfo.getSnapshot().activePanelId !== null)
            return undefined;
        const list = ctx.sessions.list.getSnapshot();
        const session = Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0);
        const root = session === undefined ? undefined : selectSessionDirectory(list, session.id);
        const appId = controller.currentApp();
        return root && appId !== undefined ? { appId, path: root } : undefined;
    };
    ctx.effect(() => ctx.shortcuts.register({
        id: 'workspace.openLocal', label: () => t('open.tooltip'), aliases: ['open workspace locally', 'open in app'],
        defaults: {
            'desktop:macos': { code: 'KeyO', modifiers: ['primary', 'alt'] },
            'desktop:windows': { code: 'KeyO', modifiers: ['primary', 'alt'] },
            'desktop:linux': { code: 'KeyO', modifiers: ['primary', 'alt'] },
            'web:macos': { code: 'KeyO', modifiers: ['primary', 'shift'] },
            'web:windows': { code: 'KeyO', modifiers: ['primary', 'shift'] },
        },
        regions: ['page', 'editable'], modals: [],
        resolve: () => {
            if (controller.operation.getSnapshot().phase === 'busy')
                return { status: 'blocked', reason: t('shortcut.busy') };
            const selected = target();
            if (selected === undefined)
                return { status: 'blocked', reason: t('shortcut.unavailable') };
            return { status: 'handled', run: () => {
                    void controller.launch(selected.appId, selected.path).then(announcement.report);
                } };
        },
    }), 'open-in-app: workspace command');
    const directoryInjected = () => ({
        hooks: {
            openInAppApps: controller.apps,
            openInAppChoice: controller.choice,
            openInAppLaunch: controller.operation,
            shortcuts: ctx.shortcuts.catalog,
        },
        launch: (appId, path) => controller.launch(appId, path),
        report: announcement.report,
        choose: (appId) => { controller.choose(appId); },
        iconUrl: appId => `${OPEN_IN_APP_ICON_PREFIX_ROUTE}/${appId}`,
    });
    ctx.slots.inject('sidebar.right.tab.files.actions', () => ctx.slots.register({
        name: 'sidebar.right.tab.files.actions',
        id: 'open-in-app', locale: NS, inject: directoryInjected,
    }, OpenInAppAction));
    const applications = (path, signal) => paths.applications(path, signal);
    const pathInjected = () => ({
        hooks: { openInAppDesktop: paths.desktop },
        loadDesktop: () => paths.load(),
        openPath: (path, action, application) => paths.openPath(path, action, application),
        applications,
        report: announcement.report,
    });
    ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
        name: 'sidebar.right.tab.document.actions',
        id: 'open-in-app',
        locale: NS,
        inject: pathInjected,
    }, OpenPathAction));
    ctx.slots.inject('sidebar.right.tab.document.unpreviewable', () => ctx.slots.register({
        name: 'sidebar.right.tab.document.unpreviewable',
        id: 'open-in-app',
        locale: NS,
        inject: pathInjected,
    }, OpenPathEmptyAction));
    const routeInjected = () => ({ report: announcement.report });
    ctx.slots.inject('deliverables.file.actions', () => ctx.slots.register({
        name: 'deliverables.file.actions', id: 'open-in-app', locale: NS, inject: routeInjected,
    }, FileRouteAction));
    ctx.slots.inject('deliverables.review.file.actions', () => ctx.slots.register({
        name: 'deliverables.review.file.actions', id: 'open-in-app', locale: NS, inject: routeInjected,
    }, FileRouteAction));
}
//# sourceMappingURL=index.js.map