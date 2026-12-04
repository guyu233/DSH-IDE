import { installReading } from "./read.js";
import { UiSessionStatus } from "./status.js";
/** Required Controller, Remote, generated reading namespace, access, renderer, and Session UI services. */
export const inject = ['remote', 'remote.sessionStatus', 'remoteAccess', 'sessions', 'slots', 'uiSession'];
/**
 * Install `ctx.uiSession.sessionStatus`, publish it through the `useSessionStatus` root hook, and follow Host reading
 * records into it.
 * @param ctx - Client root context.
 */
export function apply(ctx) {
    const status = new UiSessionStatus(ctx, ctx.sessions, ctx.uiSession.pendingInteractions);
    ctx.slots.provideRoot({ hooks: { sessionStatus: status } });
    installReading(ctx, status);
}
//# sourceMappingURL=index.js.map