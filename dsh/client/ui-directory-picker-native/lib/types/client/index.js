import { NativeDirectoryFlow } from "./flow.js";
/** Required services (cordis fiber inject): the slot registry, workspace UI service, and access. */
export const inject = ['slots', 'uiWorkspace', 'remoteAccess'];
/**
 * Client plugin body: while the current Peer may open the Host's directory
 * chooser, keep the renderless native Factory definition registered. The
 * definition is a contribution owned by this plugin's fiber; withdrawing
 * access unregisters it, and the next grant registers it again.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    const desktop = globalThis.__DSH_DIRECTORY_PICKER__;
    const pick = desktop === undefined ? () => ctx.uiWorkspace.pickDirectory() : () => desktop.pick();
    const injected = () => ({ pick });
    ctx.remoteAccess.whenAccess('directoryPicker/pick', () => ctx.slots.registerFactory({
        name: 'directory.browser.native',
        scope: 'root',
        inject: injected,
    }, NativeDirectoryFlow));
}
//# sourceMappingURL=index.js.map