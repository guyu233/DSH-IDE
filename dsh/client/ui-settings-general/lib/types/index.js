import z from '@deepseek-ai/schemastery';
/** Live runtime preferences. */
export const Config = z.object({});
/**
 * @param ctx Plugin context used for optional settings presentation.
 */
export function apply(ctx) {
    ctx.inject(['settings'], (child) => { child.effect(() => child.settings.configure({ auto: false }, ctx.fiber)); });
}
//# sourceMappingURL=index.js.map