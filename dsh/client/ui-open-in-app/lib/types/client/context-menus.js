import { jsx as _jsx } from "react/jsx-runtime";
/** Native path and URL menu contributions, independent of their trigger components. */
import { useState } from 'react';
import { IconRightUpOutlineRegular, isDshIdeShell, openIdeBrowser, openIdeFile, writeClipboard } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { listedWorkingDirectory, resolveWorkspacePath, sessionFileAddress } from '@deepseek-ai/dsh-util-workspace-path';
/**
 * How long a file menu waits for the first association answer of its file type before opening with the
 * unnamed default-application row; most first answers arrive sooner, so the row rarely changes after opening.
 */
const FIRST_ANSWER_WAIT_MS = 300;
/**
 * @param pending - settles without rejecting.
 * @param ms - longest wait.
 * @param signal - ends the wait early.
 * @returns settles when `pending` settles, after `ms`, or on abort, whichever comes first; the timer never outlives it.
 */
function settleWithin(pending, ms, signal) {
    return new Promise((settle) => {
        const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); settle(); };
        const timer = setTimeout(done, ms);
        signal.addEventListener('abort', done, { once: true });
        void pending.then(done);
    });
}
/**
 * Register native opening, original-path reveal, and URL actions.
 * @param ctx - declared plugin dependencies.
 * @param paths - existing native file actions.
 * @param t - localized action labels.
 * @param directories - installed directory applications.
 * @param report - native operation feedback shared with the application controls.
 */
export function registerContextMenus(ctx, paths, t, directories, report) {
    const fileManager = () => t(directories.apps.getSnapshot()?.includes('finder') ? 'menu.finder' : 'menu.reveal');
    const open = async (path, action, application) => {
        report(await paths.openPath(path, action, application));
    };
    const copy = async (text) => {
        const copied = await writeClipboard(text);
        ctx.contextMenus.notify(t(copied ? 'menu.copied' : 'menu.copyFailed'), copied);
    };
    // A remote target already names an absolute path; the Session's listed directory is local.
    const requestedPath = (sessionId, hostId, path) => hostId === undefined
        ? resolveWorkspacePath(listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId), path)
        : path;
    const resolvePath = async (sessionId, hostId, path, signal) => {
        const location = { path: requestedPath(sessionId, hostId, path), ...hostId === undefined ? {} : { hostId } };
        try {
            const result = await ctx.remote.workspaceFiles.stat(sessionId, location, signal);
            return result.ok ? result.value.absolutePath : undefined;
        }
        catch (_error) {
            // An unavailable metadata carrier disables path actions; URL and clipboard actions remain independent.
            signal.throwIfAborted();
            return undefined;
        }
    };
    ctx.effect(() => ctx.contextMenus.register({
        id: 'open-in-app.workspace', target: 'workspace', order: 200,
        resolve: async ({ path }, signal) => {
            await directories.load();
            signal.throwIfAborted();
            const manager = directories.apps.getSnapshot()?.find(id => ['finder', 'explorer', 'filemanager'].includes(id));
            return [{ id: 'reveal', icon: { key: 'open-in-app.reveal' }, label: fileManager(), disabled: manager === undefined,
                    failureLabel: t('path.revealError'),
                    ...manager === undefined ? {} : { run: async () => {
                            const outcome = await directories.launch(manager, path);
                            report(outcome.kind === 'failed' ? { kind: 'failed', failure: 'revealError' } : outcome);
                        } } }];
        },
    }), 'open-in-app: Workspace context menu');
    ctx.effect(() => ctx.contextMenus.register({
        id: 'open-in-app.directory', target: 'directory', order: 100,
        resolve: async ({ sessionId, path, hostId }, signal) => {
            const isLocal = hostId === undefined;
            if (isLocal)
                await paths.load();
            const absolutePath = requestedPath(sessionId, hostId, path);
            signal.throwIfAborted();
            return [
                ...isLocal ? [{
                        id: 'reveal', icon: { key: 'open-in-app.reveal' }, label: fileManager(), disabled: paths.desktop.getSnapshot() !== true,
                        run: () => open(absolutePath, 'reveal'),
                    }] : [],
                { id: 'copyPath', icon: { key: 'open-in-app.copy' }, label: t('menu.copyDirectoryPath'), run: () => copy(absolutePath) },
            ];
        },
    }), 'open-in-app: directory context menu');
    const fileMenu = (target, absolutePath) => {
        const { sessionId, path, hostId, line } = target;
        const isLocal = hostId === undefined;
        const available = absolutePath !== undefined;
        const desktop = isLocal && paths.desktop.getSnapshot() === true && available;
        // Undefined until the Host first answers for this file type; the row then opens through the association.
        const apps = desktop ? paths.cachedApplications(absolutePath) : [];
        const application = apps?.find(app => app.default);
        const openApplication = absolutePath === undefined || !desktop ? undefined
            : application !== undefined ? () => open(absolutePath, 'open', application.id)
                : apps === undefined ? () => open(absolutePath, 'open') : undefined;
        // The menu names a host, not the pane it was raised in: a floating pane is never a docked landing place.
        const openIn = (destination) => () => {
            ctx.sidebarRight.openResourceIn(sessionId, sessionFileAddress(sessionId, requestedPath(sessionId, hostId, path), hostId), {
                destination, ...(line === undefined ? {} : { params: { line } }),
            });
        };
        if (isDshIdeShell()) {
            const ideOpen = () => {
                const cwd = listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId);
                void openIdeFile(resolveWorkspacePath(cwd, path), line === undefined ? undefined : { line });
            };
            return [
                { id: 'sidebar', icon: { key: 'open-in-app.sidebar' }, label: '在 IDE 中打开', disabled: !available, run: ideOpen },
            ];
        }
        const items = [{ id: 'sidebar', icon: { key: 'open-in-app.sidebar' }, label: t('menu.openInSidebar'), disabled: !available, run: openIn('sidebar') },
            { id: 'float', icon: { key: 'open-in-app.float' }, label: t('menu.openInFloat'), disabled: !available, run: openIn('float') },
        ];
        if (isLocal) {
            items.push({ id: 'reveal', icon: { key: 'open-in-app.reveal' }, label: fileManager(), disabled: !desktop,
                ...absolutePath === undefined ? {} : { run: () => open(absolutePath, 'reveal') } }, { id: 'open', label: application ? t('open.title', { app: application.name }) : t('menu.defaultApp'),
                icon: { key: 'open-in-app.application', ...application?.icon ? { src: application.icon } : {} },
                disabled: openApplication === undefined, ...openApplication === undefined ? {} : { run: openApplication } });
        }
        items.push({ id: 'copyPath', icon: { key: 'open-in-app.copy' }, label: t('menu.copyPath'),
            run: () => copy(absolutePath ?? requestedPath(sessionId, hostId, path)) });
        return items;
    };
    // The Host path from each file target's latest successful stat and the answer its menu showed, shared by menus open
    // on one target object at once. A stat clears it while running; answers arriving meanwhile need no re-resolution, as
    // that stat's resolution reads the newest answers.
    const verified = new WeakMap();
    // The target whose changed association answer is being applied; only that re-resolution reuses the verified path,
    // so every opening runs its own stat. The in-place update relies on the registry re-resolving synchronously from
    // the notification, without which the menu stats again, and on a synchronous resolution replacing rows without
    // clearing them first, without which the rows flicker.
    let answering;
    ctx.effect(() => ctx.contextMenus.register({
        id: 'open-in-app.file', target: 'file', order: 100,
        observe: target => [{
                getSnapshot: paths.associations.getSnapshot.bind(paths.associations),
                subscribe: (listener) => {
                    // The answer this subscription last applied for a verification; answers for other file types leave it unchanged.
                    let applied;
                    return paths.associations.subscribe(() => {
                        const verification = verified.get(target);
                        if (verification === undefined)
                            return;
                        const applications = paths.cachedApplications(verification.absolutePath);
                        const current = applied?.verification === verification ? applied.applications : verification.shown;
                        if (applications === current)
                            return;
                        applied = { verification, applications };
                        answering = target;
                        try {
                            listener();
                        }
                        finally {
                            answering = undefined;
                        }
                    });
                },
            }],
        resolve: (target, signal) => {
            const reused = answering === target ? verified.get(target) : undefined;
            if (reused !== undefined)
                return fileMenu(target, reused.absolutePath);
            verified.delete(target);
            return (async () => {
                const isLocal = target.hostId === undefined;
                if (isLocal)
                    await paths.load();
                const absolutePath = await resolvePath(target.sessionId, target.hostId, target.path, signal);
                signal.throwIfAborted();
                if (absolutePath === undefined)
                    return fileMenu(target, undefined);
                if (isLocal && paths.desktop.getSnapshot() === true) {
                    // Every opening re-queries so a changed association reaches this menu; a type's first opening waits for it briefly.
                    const unanswered = paths.cachedApplications(absolutePath) === undefined;
                    const refreshed = paths.refreshApplications(absolutePath);
                    if (unanswered) {
                        await settleWithin(refreshed, FIRST_ANSWER_WAIT_MS, signal);
                        signal.throwIfAborted();
                    }
                }
                verified.set(target, { absolutePath, shown: isLocal ? paths.cachedApplications(absolutePath) : undefined });
                return fileMenu(target, absolutePath);
            })();
        },
    }), 'open-in-app: file context menu');
    ctx.effect(() => ctx.contextMenus.register({
        id: 'open-in-app.url', target: 'url', order: 100,
        resolve: ({ sessionId, url }) => [
            ...(isDshIdeShell()
                ? [{ id: 'sidebar', icon: { key: 'open-in-app.sidebar' }, label: '在 IDE 中打开', run: () => { void openIdeBrowser(url); } }]
                : [{ id: 'sidebar', icon: { key: 'open-in-app.sidebar' }, label: t('menu.openInSidebar'), disabled: ctx.sidebarRightTabs.get('browser') === undefined,
                        run: () => { ctx.sidebarRight.openTabIn(sessionId, 'browser', { params: { url } }); } }]),
            { id: 'external', label: t('menu.external'),
                run: () => { window.open(url, '_blank', 'noopener,noreferrer'); } },
            { id: 'copy', icon: { key: 'open-in-app.copy' }, label: t('menu.copyLink'), run: () => copy(url) },
        ],
    }), 'open-in-app: URL context menu');
    ctx.effect(() => ctx.contextMenus.register({
        id: 'open-in-app.image', target: 'image', order: 200,
        resolve: async (target, signal) => {
            const { sessionId, path, hostId } = target;
            if (hostId !== undefined)
                return [];
            await paths.load();
            const local = path !== undefined && sessionId !== undefined && paths.desktop.getSnapshot() === true
                ? await resolvePath(sessionId, undefined, path, signal) : undefined;
            signal.throwIfAborted();
            return [
                { id: 'reveal', icon: { key: 'open-in-app.reveal' }, label: fileManager(), disabled: local === undefined,
                    ...local !== undefined ? { run: () => open(local, 'reveal') } : {} },
            ];
        },
    }), 'open-in-app: image context menu');
}
/** @param props - icon metadata captured with the resolved action. @returns Application image or the native-open glyph. */
export function ContextMenuApplicationIcon({ icon }) {
    const [failedSource, setFailedSource] = useState();
    return icon.src && icon.src !== failedSource
        ? _jsx("img", { src: icon.src, width: 14, height: 14, alt: "", draggable: false, onError: () => { setFailedSource(icon.src); } })
        : _jsx(IconRightUpOutlineRegular, {});
}
//# sourceMappingURL=context-menus.js.map