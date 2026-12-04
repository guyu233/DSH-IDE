import { createSlotRenderer } from "./scoped-slots.js";
import { SlotRegistry } from "./registry.js";
import { UiRenderer } from "./renderer.js";
export { SlotRegistry } from "./registry.js";
/** Services required before application assembly. */
export const inject = ['modules'];
/**
 * Install the slot renderer and provide the application mount face.
 * @param ctx - Plugin context.
 */
export function apply(ctx) {
    const slots = new SlotRegistry(ctx);
    slots.install(createSlotRenderer());
    const renderer = new UiRenderer(ctx);
    ctx.effect(function* () {
        yield ctx.effect(() => () => { renderer.dispose(); }, 'ui-renderer: application lifetime');
        yield ctx.reflect.provide('uiRenderer', renderer);
    }, 'ui-renderer: service lifetime');
}
//# sourceMappingURL=index.js.map