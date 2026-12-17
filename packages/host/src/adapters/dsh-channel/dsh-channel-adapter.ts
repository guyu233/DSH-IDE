/**
 * W4.1 DSH channel adapter factory: bundles attachPeer + attachAgent behind the
 * composition-root seam (createDshChannelAdapter(ctx, { kernel, broker, bridge })).
 */
import { attachPeer } from './attach.ts'
import { attachAgent } from './agent-attach.ts'

export function createDshChannelAdapter(ctx: any, deps: { kernel: any; broker: any; bridge?: any }) {
	return {
		attachPeer: () => attachPeer(ctx, deps.kernel, deps.broker, { bridge: deps.bridge }),
		attachAgent: () => attachAgent(ctx, deps.broker),
	}
}
