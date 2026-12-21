import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { SourceBody } from "./SourceBody.js";
import { SettingsRow } from "./SettingsRow.js";
import { en, ja, es, fr, de, ru, pt, zh } from "./locales.js";
/** The builtin Code renderer whose keyed body this module shadows; registered by `../code/index.ts`. */
const CODE_BODY_ID = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/code';
const NS = 'sidebarSourcePreview';
/** Host entry whose `newFilePreview` field the settings switch edits. */
const SETTINGS_ENTRY = 'ui-sidebar-documentpreview';
const FIND = { code: 'KeyF', modifiers: ['primary'] };
/** Shadowing rank below the default 0 of the Code body, so this body renders in its place. */
const SHADOW_PRIORITY = -1;
/**
 * Register the settings switch, and while the synced field is on, the editor body under the Code renderer's key and
 * its find shortcut. The Code renderer's metadata, viewer-menu entry, and default body stay unchanged.
 * @param ctx - owning plugin context.
 * @param newFilePreview - this package's synced `newFilePreview` field; the switch writes it through the settings form.
 */
export function apply(ctx, newFilePreview) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }));
    const t = ctx.locale.bind(NS);
    const form = ctx.configForms.get(SETTINGS_ENTRY);
    ctx.effect(() => ctx.configForms.whileServed([SETTINGS_ENTRY], () => ctx.slots.inject('settings.general.group.display.item', () => ctx.slots.register({
        name: 'settings.general.group.display.item', id: 'new-file-preview', order: 35, locale: NS,
        inject: () => ({
            hooks: { newFilePreview: form },
            setEnabled: enabled => form.set('newFilePreview', enabled),
        }),
    }, SettingsRow))), 'ui-sidebar-documentpreview: new file preview setting');
    // Find in file stays editor-local; the fixed row reserves Mod+F against editable bindings and supplies its keycaps.
    const findShortcut = createSnapshotStore(undefined, { flush: 'sync' });
    const enabled = () => newFilePreview.get() === true;
    /**
     * Keep a registration alive exactly while the synced field is on.
     * @param register - registers the contribution and returns its disposer.
     * @returns the disposer ending the watch and any live registration.
     */
    const whileEnabled = (register) => {
        let dispose;
        const sync = () => {
            if (enabled() === (dispose !== undefined))
                return;
            if (enabled()) {
                dispose = register();
                return;
            }
            dispose?.();
            dispose = undefined;
        };
        const unsubscribe = newFilePreview.subscribe(sync);
        sync();
        return () => {
            unsubscribe();
            dispose?.();
        };
    };
    ctx.effect(() => whileEnabled(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
        name: 'sidebar.right.tab.document', key: CODE_BODY_ID, priority: SHADOW_PRIORITY, locale: NS,
        inject: () => ({ hooks: { findShortcut } }),
    }, SourceBody))), 'ui-sidebar-documentpreview: new file preview body');
    ctx.inject(['shortcuts'], (scope) => {
        const described = scope.shortcuts.describeBinding(FIND);
        /* v8 ignore next -- the primary modifier always resolves to one physical modifier. */
        if (described.binding === null)
            return;
        const { keys, binding } = described;
        scope.effect(() => whileEnabled(() => {
            const dispose = scope.shortcuts.registerFixed({
                id: 'documentPreview.source.find', label: () => t('search'),
                keys, bindings: [FIND], group: 'application',
            });
            findShortcut.set({ keys, modifier: binding.modifiers.includes('meta') ? 'meta' : 'control' });
            return () => {
                findShortcut.set(undefined);
                dispose();
            };
        }), 'ui-sidebar-documentpreview: new file preview find shortcut');
    });
}
//# sourceMappingURL=index.js.map