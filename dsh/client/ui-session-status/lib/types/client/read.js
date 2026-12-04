import { RemoteSnapshotStream } from '@deepseek-ai/dsh-api-gateway/client';
import { installReadingAcknowledgements } from "./acknowledge.js";
const CARRIER_LOST = 'gateway/carrier-lost';
/**
 * Follow Host reading records into the status table's reading model and acknowledge reading in the visible main view.
 * The stream runs only while the current Peer may follow it, so a LiveShare viewer opens no stream and keeps
 * `readingReady` false; carrier reconnection replaces the complete reading baseline.
 * @param ctx - Client root context with `remote`, `remoteAccess`, and `sessions`.
 * @param status - status table whose reading model receives the records.
 */
export function installReading(ctx, status) {
    const reading = status.reading;
    installReadingAcknowledgements(ctx, ctx.sessions, reading);
    // Each access grant runs one stream. Disposal stops failure reports and carrier retries at once, but a frame
    // already handed to the consumer can still arrive, so a revoked or superseded stream's frames are discarded.
    let active;
    const granted = () => active !== undefined;
    ctx.remoteAccess.whenAccess('sessionStatus/follow', function* () {
        const token = {};
        active = token;
        const current = () => active === token;
        const stream = ctx.remote.$stream({
            name: 'Session reading state',
            open: signal => ctx.remote.sessionStatus.follow(signal),
            carrierFailed: () => { reading.disconnected(); },
            ended: () => Object.assign(new Error('Session reading state stream ended'), { code: CARRIER_LOST }),
        });
        const control = new RemoteSnapshotStream(stream, {
            name: 'Session reading state',
            isSnapshot: (frame) => frame.type === 'baseline',
            replace: (frame) => { if (current())
                reading.replace(frame.items); },
            update: (frame) => { if (current())
                reading.accept(frame.state); },
            failed: (error) => {
                reading.disconnected();
                console.error('[session-status] Reminders could not be synchronized. Reload the page to reconnect:', error);
            },
        });
        control.start();
        yield async () => {
            active = undefined;
            reading.disconnected();
            await control.dispose();
            // A later grant owns readiness once it starts; otherwise reading stays unavailable.
            if (!granted())
                reading.disconnected();
        };
    });
}
//# sourceMappingURL=read.js.map