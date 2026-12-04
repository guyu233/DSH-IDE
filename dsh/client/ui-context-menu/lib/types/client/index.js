/** Window-local menu capability and its Web overlay. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { MENU_TRANSITION_MS } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { menuTargetKey } from "./target-key.js";
import { MenuRegistry } from "./registry.js";
import { createMenuStore } from "./store.js";
import { dictionaries } from "./locales.js";
import { MenuOverlay } from "./View.js";
import { ContextMenuButton } from "./Button.js";
import { isContextMenuTrigger } from "./external-trigger.js";
import { createContextMenuBindings } from "./trigger.js";
export { createMenuStore } from "./store.js";
/** Preparation budget while the Host sends none; the value the Client used before the field moved to the Host. */
const ABSENT_RESOLUTION_TIMEOUT_MS = 1000;
/** Required overlay and localization services. */
export const inject = ['slots', 'locale', 'shortcuts'];
/** @param ctx - plugin-owned Client context. @param config - Host-synced preparation budget, read when each menu prepares. */
export function apply(ctx, config) {
    ctx.effect(() => ctx.locale.register('contextMenu', dictionaries), 'context menu: locale');
    const t = ctx.locale.bind('contextMenu');
    const handle = createMenuStore();
    const instance = handle.create();
    const store = { ...handle, create: () => instance };
    const targetSource = createSnapshotStore(null);
    // Instance id of the element whose activation opened the current popup.
    const opener = createSnapshotStore(null);
    let sequence = 0;
    let active;
    let closeTimer;
    let openingTimer;
    let finishOpening;
    let returnFocus = null;
    let disposed = false;
    const notify = (text, success = false, action) => {
        if (disposed)
            return;
        const id = ++sequence;
        instance.actions.notify({ id, text, success, ...action === undefined ? {} : { action: {
                    label: action.label,
                    onClick: () => {
                        if (disposed || instance.getSnapshot().notice?.id !== id)
                            return;
                        instance.actions.notify(null);
                        try {
                            void Promise.resolve(action.run()).catch(() => { notify(action.failureLabel); });
                        }
                        catch (_error) {
                            notify(action.failureLabel);
                        }
                    },
                } } });
    };
    const registry = new MenuRegistry((message) => { notify(message ?? t('failed')); }, () => config.resolutionTimeoutMs.get() ?? ABSENT_RESOLUTION_TIMEOUT_MS);
    const cancelOpening = () => {
        clearTimeout(openingTimer);
        finishOpening?.();
        finishOpening = undefined;
        active?.unsubscribe();
        active?.resolution.dispose();
        active = undefined;
        targetSource.set(null);
        opener.set(null);
    };
    const dismiss = (replacing) => {
        cancelOpening();
        clearTimeout(closeTimer);
        if (instance.getSnapshot().target === null)
            return;
        instance.actions.exit(replacing);
        closeTimer = setTimeout(() => { instance.actions.close(); }, replacing ? MENU_TRANSITION_MS.replace : MENU_TRANSITION_MS.dismiss);
    };
    const close = () => { dismiss(false); };
    // A repeated gesture closes; toggling controls compare their opener instead.
    const gesture = (target, point, owner) => {
        const previous = active;
        if (previous !== undefined
            && Math.hypot(previous.point.x - point.x, previous.point.y - point.y) <= 4
            && menuTargetKey(previous.target) === menuTargetKey(target)) {
            close();
            return;
        }
        show(target, point);
        if (owner !== undefined)
            opener.set(owner);
    };
    const contextMenus = {
        active: targetSource, opener, registeredKinds: registry.registeredKinds,
        register: input => registry.register(input), resolve: target => registry.resolve(target), notify, close,
        open: (target, point, options) => {
            if (options === undefined) {
                gesture(target, point);
                return;
            }
            show(target, point);
            opener.set(options.opener);
        },
    };
    function show(target, point) {
        const focused = document.activeElement;
        if (focused === null || focused.closest('[data-context-menu]') === null) {
            returnFocus = focused;
        }
        dismiss(true);
        const resolution = registry.resolve(target);
        targetSource.set(target);
        let displayed = false;
        const publish = () => { if (displayed)
            instance.actions.items(resolution.source.getSnapshot()); };
        const occurrence = { resolution, unsubscribe: resolution.source.subscribe(publish), target, point };
        active = occurrence;
        const delay = new Promise((resolve) => {
            finishOpening = resolve;
            openingTimer = setTimeout(resolve, MENU_TRANSITION_MS.prepare);
        });
        void Promise.all([resolution.ready, delay]).then(() => {
            if (active !== occurrence)
                return;
            clearTimeout(closeTimer);
            instance.actions.open(target, point);
            displayed = true;
            publish();
        });
    }
    ctx.provide('contextMenus', contextMenus);
    ctx.slots.registerFactory({
        name: 'contextMenu.button', scope: 'root', inline: true,
        inject: () => ({
            hooks: { opener, registeredKinds: registry.registeredKinds },
            toggle: (button, target, point) => {
                if (disposed)
                    return;
                if (opener.getSnapshot() === button) {
                    close();
                    return;
                }
                contextMenus.open(target, point, { opener: button });
            },
        }),
    }, ContextMenuButton);
    const bindings = createContextMenuBindings(gesture, () => !disposed);
    ctx.slots.provideRoot({ props: { useContextMenu: () => bindings } });
    ctx.effect(() => {
        const outside = (event) => {
            const target = event.target;
            if (event.button === 2 || isContextMenuTrigger(target) || target.closest?.('[role="menu"]'))
                return;
            close();
        };
        const context = (event) => { if (!event.defaultPrevented)
            close(); };
        const escape = (event) => {
            if (active !== undefined && instance.getSnapshot().target === null && event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                close();
            }
        };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('contextmenu', context);
        window.addEventListener('keydown', escape, true);
        return () => {
            disposed = true;
            cancelOpening();
            clearTimeout(closeTimer);
            registry.dispose();
            instance.actions.close();
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('contextmenu', context);
            window.removeEventListener('keydown', escape, true);
        };
    }, 'context menu: lifetime');
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'context-menu', store, locale: 'contextMenu',
        children: {
            'contextMenu.content': { kind: 'keyed', scope: 'root' },
            'contextMenu.icon': { kind: 'keyed', scope: 'root', inline: true },
        },
        inject: () => ({ hooks: { catalog: ctx.shortcuts.catalog }, close, returnFocus: () => returnFocus, select: (id) => {
                const selected = active?.resolution;
                active?.unsubscribe();
                active = undefined;
                targetSource.set(null);
                opener.set(null);
                dismiss(false);
                selected?.select(id);
                selected?.dispose();
            } }),
    }, MenuOverlay));
}
//# sourceMappingURL=index.js.map