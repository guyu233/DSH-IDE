import { BrowseDirectoryFlow, DirectoryBrowserDialog } from "./flow.js";
import { de, en, es, fr, ja, NS, pt, ru, zh } from "./locales.js";
/** Required services (cordis fiber inject): the slot registry, workspace UI service, and locale. */
export const inject = ['slots', 'uiWorkspace', 'locale'];
/**
 * Client plugin body: register the dialog's dictionaries and both Factory
 * definitions, all owned by this plugin's fiber.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'directory-picker-browse: dialog dictionaries');
    const injected = () => ({
        listDirectory: (path, signal) => ctx.uiWorkspace.listDirectory(path, signal),
        createDirectory: (path, name) => ctx.uiWorkspace.createDirectory(path, name),
        t: ctx.locale.bind(NS),
    });
    // One definition replaces the former three hole registrations. It depends
    // on no parent declaration and is live for this plugin's lifetime whether
    // or not a backend is mounted or any occurrence renders it.
    ctx.slots.registerFactory({
        name: 'directory.browser.web',
        scope: 'root',
        inject: injected,
    }, BrowseDirectoryFlow);
    ctx.slots.registerFactory({
        name: 'directory.browser.dialog',
        scope: 'root',
        inject: () => ({ t: ctx.locale.bind(NS) }),
    }, DirectoryBrowserDialog);
}
//# sourceMappingURL=index.js.map