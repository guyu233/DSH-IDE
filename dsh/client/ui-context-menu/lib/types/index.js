import z from '@deepseek-ai/schemastery';
/** Live preparation budget synced to the browser. */
export const Config = z.object({
    resolutionTimeoutMs: z.natural().min(1).default(1000).volatile(),
});
/**
 * Register the browser plugin without Host behavior; the Loader validates the entry's Config, and the browser face
 * receives its volatile fields.
 * @param _ctx - Host context; unused.
 * @param _config - validated Config; unused on the Host.
 */
export function apply(_ctx, _config) { }
//# sourceMappingURL=index.js.map