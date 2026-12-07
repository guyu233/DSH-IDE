/**
 * L4 Agent attach: model-facing ide.* tools + automatic editor context.
 *
 * Inbox ownership: assembly (`index.js`) creates the inbox; Peer transports
 * take/complete; this layer only asks. Does not spawn windows, hold credentials,
 * or call Launch (L4 ↛ L2).
 */
import { installIdeAutoContext } from './auto-context.mjs'
import { registerIdeTools } from './tools.js'
import { trace } from '../shared/trace.mjs'

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ ask: Function, take: Function, complete: Function, dispose: Function }} inbox
 */
export function attachAgent(ctx, inbox) {
	ctx.inject(['tools'], () => {
		ctx.effect(() => registerIdeTools(ctx, inbox), 'dsh-ide: ide tools')
		trace('ide.* tools registered')
	})

	ctx.effect(
		() => installIdeAutoContext(ctx, inbox, trace),
		'dsh-ide: auto context',
	)
}
