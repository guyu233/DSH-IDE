/**
 * L4 Agent attach: model-facing `ide_*` tools + automatic editor context.
 *
 * Inbox ownership: assembly (`index.js`) creates the inbox; Peer transports
 * take/complete; this layer only asks. Does not spawn windows, hold credentials,
 * or call Launch (L4 ↛ L2).
 *
 * Tool lifecycle: `agent/tools.js` is imported lazily while an IDE long-polls
 * the inbox, and `@deepseek-ai/dsh-tools` is loaded only at that point (the
 * `defineTool` runtime is not needed on a cold apply). IDE-only tools mount on
 * presence; Shared tools stay mounted without an IDE and answer `unavailable`.
 *
 * Cordis: capture `tools` **synchronously** inside `inject(['tools'])` before any
 * `await` / `.then`. Reading `ctx.tools` after an async gap throws
 * `cannot get property "tools" without inject`.
 *
 * Host isolation: load failure → detailed PLUGIN FAULT + dispose this plugin
 * scope only. Never rethrow on a microtask / unhandled rejection (that kills DSH).
 */
import { installIdeAutoContext } from './auto-context.mjs'
import { reportPluginFault } from '../shared/host-safe.mjs'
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
	ctx.inject(['tools'], (injected) => {
		const tools = injected.tools
		if (!tools || typeof tools.register !== 'function') {
			const error = new Error('dsh-ide: tools service missing after inject')
			reportPluginFault('L4/tools-inject', error)
			try {
				injected.scope.dispose()
			} catch (disposeError) {
				reportPluginFault('L4/tools-inject-dispose', disposeError)
			}
			return
		}

		injected.effect(() => {
			let disposed = false
			let wantLive = false
			/** @type {(() => void) | undefined} */
			let unregister
			/** @type {Promise<void> | undefined} */
			let loading

			const dropTools = (reason) => {
				if (!unregister) return
				try {
					unregister()
				} catch (error) {
					reportPluginFault('L4/ide-tools-unregister', error)
				}
				unregister = undefined
				trace(`ide tool extension released (${reason})`)
			}

			const ensureTools = () => {
				if (disposed || !wantLive || unregister || loading) return
				loading = Promise.all([import('./tools.js'), import('@deepseek-ai/dsh-tools')])
					.then(([{ registerIdeTools }, api]) => {
						loading = undefined
						if (disposed || !wantLive || unregister) return
						unregister = registerIdeTools(tools, inbox, api)
						trace('ide tool extension mounted (7 model tools registered)')
					})
					.catch((error) => {
						loading = undefined
						if (disposed) return
						reportPluginFault('L4/ide-tools-load', error, {
							detail: 'ide.* tools failed — disposing plugin scope only (Host must keep running)',
						})
						try {
							injected.scope.dispose()
						} catch (disposeError) {
							reportPluginFault('L4/ide-tools-dispose', disposeError)
						}
					})
			}

			const onPresence = (live) => {
				if (disposed) return
				wantLive = live === true
				if (wantLive) ensureTools()
				else dropTools('no IDE poller')
			}

			const stopPresence = typeof inbox.subscribePresence === 'function'
				? inbox.subscribePresence(onPresence)
				: (wantLive = true, ensureTools(), () => {})

			return () => {
				disposed = true
				wantLive = false
				try {
					stopPresence?.()
				} catch (error) {
					reportPluginFault('L4/ide-tools-presence', error)
				}
				dropTools('dispose')
			}
		}, 'dsh-ide: ide tools')
	})

	ctx.effect(
		() => installIdeAutoContext(ctx, inbox, trace),
		'dsh-ide: auto context',
	)
}
