/** Application submenus for captured Sessions, shared by header and row menus. */
import { listedWorkingDirectory } from '@deepseek-ai/dsh-util-workspace-path';
import { OPEN_IN_APP_ICON_PREFIX_ROUTE } from '@deepseek-ai/dsh-host-open-in-app/shared';
import { APP_LABEL_KEY } from './applications.js';
/**
 * Share directory availability, successful choices, and launch feedback with the file-tree control.
 * @param ctx - owning plugin context.
 * @param controller - directory application catalog and launcher.
 * @param t - localized action labels.
 * @param report - app-wide native operation feedback; launch failures resolve without registry feedback.
 */
export function registerSessionOpenWith(ctx, controller, t, report) {
    const resolve = ({ sessionId }) => {
        // The Session menu opens the checkout the Session works in, not the directory it was created in.
        const directory = listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId);
        const applications = (controller.apps.getSnapshot() ?? []).flatMap((id) => {
            const key = APP_LABEL_KEY[id];
            return key === undefined ? [] : [{ id, name: t(key) }];
        });
        if (!directory || applications.length === 0)
            return [];
        const disabled = controller.operation.getSnapshot().phase === 'busy';
        return [{
                id: 'openWith', label: t('menu.openIn'), icon: { key: 'open-in-app.application' }, disabled,
                children: applications.map(({ id, name }) => ({
                    id: `app:${id}`, label: name, disabled,
                    icon: { key: 'open-in-app.application', src: `${OPEN_IN_APP_ICON_PREFIX_ROUTE}/${id}` },
                    run: async () => {
                        const outcome = await controller.launch(id, directory);
                        if (outcome.kind === 'opened')
                            controller.choose(id);
                        report(outcome);
                    },
                })),
            }];
    };
    for (const target of ['session', 'sessionHeader']) {
        ctx.effect(() => ctx.contextMenus.register({
            id: 'open-in-app.openWith', target, order: 500,
            observe: () => [controller.apps, controller.operation, ctx.sessions.list, ctx.locale],
            resolve: value => resolve(value).map(action => target === 'sessionHeader' ? { ...action, separatorBefore: true } : action),
        }), `open-in-app: ${target} directory menu`);
    }
}
//# sourceMappingURL=session-open-with.js.map