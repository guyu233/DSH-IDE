import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { AppFrame } from './AppFrame.js';
import { resolveSidebarCollapsed } from './columns.js';
import { createLayoutStore, LAYOUT_WIDTHS_STORAGE_KEY, saveLayoutWidths } from './stores.js';
import { LayoutController } from './service.js';
import { en, ja, es, fr, de, ru, pt, zh } from './shortcut-locales.js';
import { ThemePresenter } from './theme-presenter.js';
// Contract exports only (export-convergence rule: cross-package consumers
// keep a symbol exported; test-only/package-internal symbols live off /src).
// ILayout: the ctx.layout face consumers and test fakes type against.
// OwnerShare contracts below are the render-side halves registrants compose
// against; the frame components and the store factory are package-internal.
export { LayoutController } from './service.js';
/** Required services (cordis fiber inject — the loader passes all module exports as an object plugin). */
export const inject = ['slots', 'theme', 'locale', 'shortcuts'];
/**
 * Client plugin body: provide ctx.layout, then one register() call — AppFrame
 * into 'root' with its child-slot declarations, the layout store seat,
 * and the shared root instance supplying commands and the panel-info source.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register('shortcuts.layout', { zh, en, ja, es, fr, de, ru, pt }), 'layout: command labels');
    const t = ctx.locale.bind('shortcuts.layout');
    ctx.effect(() => {
        // Headless profiles can instantiate client registrations without browser media APIs.
        const query = typeof matchMedia === 'function'
            ? matchMedia('(device-posture: folded) and (orientation: landscape)') : undefined;
        const foldedLandscape = {
            getSnapshot: () => query?.matches ?? false,
            subscribe: (listener) => {
                query?.addEventListener('change', listener);
                return () => { query?.removeEventListener('change', listener); };
            },
        };
        const savedWidths = createSnapshotStore(null, { persist: { name: LAYOUT_WIDTHS_STORAGE_KEY } });
        const handle = createLayoutStore(savedWidths.getSnapshot());
        const instance = handle.create();
        const store = { ...handle, create: () => instance };
        const disposeWidths = saveLayoutWidths(instance, savedWidths);
        const retainMainPanels = () => {
            instance.actions.retainMainPanels(ctx.slots.entries('main').flatMap(entry => entry.options.key === undefined ? [] : [entry.options.key]));
        };
        const panelInfo = {
            getSnapshot: () => instance.getSnapshot().panelInfo,
            subscribe: listener => instance.subscribe(listener),
        };
        const sidebarOccupied = {
            getSnapshot: () => ctx.slots.entries('sidebar').length > 0,
            subscribe: listener => ctx.slots.subscribe('sidebar', listener),
        };
        // Surfaces outside the frame (the conversation header's corner seat) draw
        // their own open/close control; it follows the same collapse solve the
        // frame uses, so the two can never disagree.
        const sidebarCollapsed = {
            getSnapshot: () => resolveSidebarCollapsed(instance.getSnapshot().layoutInfo, sidebarOccupied.getSnapshot()),
            subscribe: (listener) => {
                const stopLayout = instance.subscribe(listener);
                const stopSlots = ctx.slots.subscribe('sidebar', listener);
                return () => {
                    stopLayout();
                    stopSlots();
                };
            },
        };
        const layout = new LayoutController(instance.actions, id => ctx.slots.entries('main').some(entry => entry.options.key === id), panelInfo, sidebarCollapsed);
        const disposePanelInfo = ctx.slots.provideRoot({ hooks: { panelInfo: layout.panelInfo } });
        const disposeService = ctx.reflect.provide('layout', layout);
        const disposeRegistration = ctx.slots.register({
            name: 'root',
            locale: 'common',
            children: {
                'sidebar': { kind: 'single', scope: 'root' },
                'main': { kind: 'keyed', scope: 'root' },
                'rightbar': { kind: 'single', scope: 'root' },
                'shell.bottom': { kind: 'single', scope: 'root' },
                'shell.overlay': { kind: 'list', scope: 'root' },
                'shell.leading': { kind: 'single', scope: 'root' },
            },
            store,
            inject: () => ({ hooks: { foldedLandscape, sidebarOccupied } }),
        }, AppFrame);
        const disposeShortcut = ctx.shortcuts.register({
            id: 'sidebar.left.toggle', label: () => t('toggle'), aliases: ['sidebar', 'toggle left sidebar'],
            defaults: {
                'desktop:macos': { code: 'KeyB', modifiers: ['primary'] },
                'desktop:windows': { code: 'KeyB', modifiers: ['primary'] },
                'desktop:linux': { code: 'KeyB', modifiers: ['primary'] },
                'web:macos': { code: 'KeyB', modifiers: ['primary', 'alt'] },
                'web:windows': { code: 'KeyB', modifiers: ['primary', 'alt'] },
            },
            regions: ['page', 'editable'], modals: ['sidebar'],
            resolve: ({ modal }) => modal !== null && modal !== 'sidebar'
                ? { status: 'pass' }
                : { status: 'handled', run: () => { layout.toggleSidebar(); } },
        });
        const disposePanels = ctx.slots.subscribe('main', retainMainPanels);
        retainMainPanels();
        return () => {
            disposeShortcut();
            layout.dispose();
            disposePanels();
            disposeRegistration();
            disposePanelInfo();
            disposeWidths();
            // provide()'s disposer settles asynchronously; teardown is synchronous fire-and-forget.
            void disposeService();
        };
    }, 'ui-layout: service + root registration');
    // Theme presentation: pure DOM writes from resolved snapshots — initial
    // state through the getter once, then event-driven only; no React path.
    ctx.effect(() => {
        const presenter = new ThemePresenter();
        presenter.start();
        // DSH-IDE (WB-Q4): the IDE rewrites DSH global CSS onto its theme hosts, so
        // the tokens ThemePresenter writes to document.body must also reach every
        // bridge root (host box, rightbar canvas, floating portal, adopted portals).
        // Mirror only the custom properties / dark attribute the presenter owns.
        const mirrored = new Map();
        const mirrorRoots = () => {
            const bridge = globalThis.__DSH_IDE_THEME__;
            const roots = bridge?.getRoots?.() ?? [];
            const bodyStyle = document.body.style;
            const source = document.documentElement.getAttribute('data-ds-theme-source');
            const colorScheme = document.documentElement.style.colorScheme;
            const dark = document.body.hasAttribute('data-ds-dark-theme');
            for (const root of roots) {
                const previous = mirrored.get(root);
                if (previous)
                    for (const name of previous)
                        root.style.removeProperty(name);
                const next = [];
                for (let index = 0; index < bodyStyle.length; index++) {
                    const name = bodyStyle.item(index);
                    if (!name.startsWith('--'))
                        continue;
                    root.style.setProperty(name, bodyStyle.getPropertyValue(name));
                    next.push(name);
                }
                mirrored.set(root, next);
                root.toggleAttribute('data-ds-dark-theme', dark);
                if (source === null)
                    root.removeAttribute('data-ds-theme-source');
                else
                    root.setAttribute('data-ds-theme-source', source);
                root.style.colorScheme = colorScheme;
            }
            for (const root of [...mirrored.keys()]) {
                if (!roots.includes(root)) {
                    const previous = mirrored.get(root);
                    if (previous)
                        for (const name of previous)
                            root.style.removeProperty(name);
                    root.removeAttribute('data-ds-dark-theme');
                    root.removeAttribute('data-ds-theme-source');
                    root.style.colorScheme = '';
                    mirrored.delete(root);
                }
            }
        };
        const paint = (snapshot = ctx.theme.getTheme()) => {
            presenter.apply(snapshot);
            mirrorRoots();
            // DSH Appearance owns workbench chrome: push the preference across the IDE bridge.
            const preference = snapshot.preference === 'light' || snapshot.preference === 'dark' || snapshot.preference === 'system'
                ? snapshot.preference
                : snapshot.active.colorScheme;
            try {
                globalThis.__DSH_IDE_THEME__
                    ?.applyHostPreference?.(preference);
            }
            catch {
                /* bridge optional outside IDE */
            }
        };
        paint();
        const off = ctx.on('theme/change', paint);
        // Roots change and workbench colorScheme flips both notify here; ThemePresenter
        // resolves Host `system` against the bridge so AuxBar panels stay opaque.
        const bridge = globalThis.__DSH_IDE_THEME__;
        const offRoots = bridge?.subscribe?.(() => { paint(); });
        return () => {
            off();
            offRoots?.();
            presenter.dispose();
            for (const root of mirrored.keys()) {
                const previous = mirrored.get(root);
                if (previous)
                    for (const name of previous)
                        root.style.removeProperty(name);
                root.removeAttribute('data-ds-dark-theme');
                root.removeAttribute('data-ds-theme-source');
                root.style.colorScheme = '';
            }
            mirrored.clear();
        };
    }, 'ui-layout: theme presenter');
}
//# sourceMappingURL=index.js.map