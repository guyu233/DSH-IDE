import z from '@deepseek-ai/schemastery';
import { API_PATH } from "./api-path.js";
import { bridge, DEFAULT_MAX_REQUEST_BODY_BYTES } from "./http-bridge.js";
import { assertTrustedAuthority } from "./api-request-trust.js";
import { HostConnectionService } from "./rpc-host.js";
import { ConnectionAuthentication } from "./authentication.js";
import { ConnectionRecoveryConfigSchema, resolveConnectionConfig } from "./recovery-config.js";
export { RpcId, transportError } from "./rpc.js";
export { Peer } from "./peer.js";
export { CONNECT_PATH } from "./connect-protocol.js";
export { clientRequestSchema, rpcErrorSchema, rpcIdSchema, rpcMessageSchema, rpcResultSchema, serverResponseSchema, } from "./rpc-schema.js";
export { HostConnectionService } from "./rpc-host.js";
export { ConnectionAuthentication } from "./authentication.js";
export { API_PATH } from "./api-path.js";
/** Stable Cordis plugin name. */
export const name = 'client-connection';
/** Headroom for RPC JSON fields around aggregate base64 image payloads. */
const REQUEST_ENVELOPE_HEADROOM_BYTES = 1024 * 1024;
function assertImageBodyCapacity(ctx, maxRequestBodyBytes) {
    const attachments = ctx.get('attachments');
    if (attachments === undefined)
        return;
    const requiredImageBodyBytes = Math.ceil(attachments.imageLimits.maxMessageImageBytes * 4 / 3) + REQUEST_ENVELOPE_HEADROOM_BYTES;
    if (maxRequestBodyBytes < requiredImageBodyBytes) {
        throw new Error(`client-connection maxRequestBodyBytes (${String(maxRequestBodyBytes)}) must be at least `
            + `${String(requiredImageBodyBytes)} for the configured aggregate image limit`);
    }
}
/** Services required before providing Connection. */
export const inject = [];
/** Host request limits and trusted authorities; `recovery` is synced to the browser. */
export const Config = z.object({
    recovery: ConnectionRecoveryConfigSchema.default({}).volatile(),
    trustedHosts: z.array(String).default([]),
    maxRequestBodyBytes: z.natural().min(1).default(DEFAULT_MAX_REQUEST_BODY_BYTES),
});
/**
 * Provides carrier-neutral RPC and Fetch registries. When `webServer` is
 * present, the plugin applies Host/Origin checks and registered authentication
 * to WebServer routes and mounts the `/api` browser transport.
 * @param ctx - Host plugin context.
 * @param config - resolved plugin config (schema defaults applied).
 */
export function apply(ctx, config) {
    // Config boundary: the schema admits a NaN backoff factor, which the synced Config projection cannot carry as lossless
    // JSON; rejecting it at load keeps a row with an unprojectable recovery value off the graph.
    resolveConnectionConfig(config?.recovery?.get());
    // The Loader resolves schema defaults; hand-built test contexts may pass none.
    const trustedHosts = config?.trustedHosts ?? [];
    const maxRequestBodyBytes = config?.maxRequestBodyBytes ?? DEFAULT_MAX_REQUEST_BODY_BYTES;
    // Config boundary: a malformed entry fails the load loudly here rather than
    // silently authorizing its hostname prefix at request time.
    for (const entry of trustedHosts)
        assertTrustedAuthority(entry);
    assertImageBodyCapacity(ctx, maxRequestBodyBytes);
    new ConnectionAuthentication(ctx);
    ctx.inject(['connection.authentication'], (connectionCtx) => {
        const connection = new HostConnectionService(connectionCtx, trustedHosts);
        connectionCtx.inject(['webServer'], (webCtx) => {
            assertImageBodyCapacity(webCtx, maxRequestBodyBytes);
            const fetchHandler = connection.createSharedFetchHandler(API_PATH);
            const route = {
                kind: 'prefix',
                path: API_PATH,
                auth: 'required',
                handler: async (req, res, peer) => {
                    if (peer === undefined || res.destroyed)
                        return;
                    await webCtx.waterfall('connection/request', req, res, () => bridge(req, res, fetchHandler, peer, maxRequestBodyBytes));
                },
            };
            webCtx.effect(() => webCtx.webServer.register(route), 'client-connection: /api route');
        });
    });
    ctx.inject(['attachments'], (attachmentCtx) => {
        assertImageBodyCapacity(attachmentCtx, maxRequestBodyBytes);
    });
}
//# sourceMappingURL=index.js.map