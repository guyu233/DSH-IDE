/**
 * L4 Agent attach: model-facing ide.* tools + automatic editor context.
 *
 * Talks to the IDE only through the reverse inbox (owned by Peer). Does not
 * spawn windows, hold tickets, or call Launch.
 */
import { installIdeAutoContext } from './auto-context.mjs'
import { createInbox } from './inbox.mjs'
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
