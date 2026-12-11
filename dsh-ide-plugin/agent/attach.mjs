/**
 * L4 Agent attach: automatic editor context only.
 *
 * Model-facing `ide_*` tools are **not implemented** (capability §2). When §2
 * lands, add a tools module and its inject here — do not resurrect an empty
 * mount path: a registration surface that registers nothing is not a contract,
 * it is a failure mode (probe-l4-inject-crash documented the Host-fatal variant).
 *
 * Inbox ownership: assembly (`index.js`) creates the inbox; Peer transports
 * take/complete; this layer only asks. Does not spawn windows, hold credentials,
 * or call Launch (L4 ↛ L2).
 */
import { installIdeAutoContext } from './auto-context.mjs'
import { trace } from '../shared/trace.mjs'

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{
 *   ask: Function,
 *   take: Function,
 *   complete: Function,
 *   dispose: Function,
 *   subscribePresence?: (listener: (live: boolean) => void) => () => void,
 * }} inbox
 */
export function attachAgent(ctx, inbox) {
	ctx.effect(
		() => installIdeAutoContext(ctx, inbox, trace),
		'dsh-ide: auto context',
	)
}
