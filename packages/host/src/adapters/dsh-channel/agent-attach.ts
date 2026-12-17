/**
 * L4 Agent attach: IDE environment capabilities only.
 *
 * Inbox ownership: assembly (`index.js`) creates the inbox; Peer transports
 * take/complete; this layer only asks. Does not spawn Electron, hold credentials,
 * call Launch, or register Host tools (L4 ↛ L2/L3).
 *
 * ## Desktop ⊥ IDE coexistence (IDE-DEF-34 · R8)
 *
 * IDE environment capabilities stay on the inbox / `dsh.ide.*` path. Presence gates
 * and IDE-only Host tools are removed: Desktop, sibling plugins, and DSH inside
 * DSH-IDE share one Host and must stay usable at the same time. Per WI-036 / R8
 * §2.1 the sole HOST-TOOL (`scm_status`) is registered unconditionally by the
 * plugin in apply: no presence mount, no `isLive`, no session visibility filter.
 * `tools` is captured synchronously inside `inject(['tools'], …)`; dsh-tools is
 * imported asynchronously, then registration/failure stays inside the fiber-safe
 * boundary. Plugin faults are reported and dispose this scope only.
 *
 * Test seam: offline probes cannot load the installed dsh-tools asar shim, so
 * `attachAgent(ctx, inbox, { toolsApi })` accepts a function returning the api.
 */
import { installIdeAutoContext } from './auto-context.ts'
import { registerIdeTools } from './agent-tools.ts'
import { reportPluginFault } from '../../shared/host-safe.ts'
import { trace } from '../../shared/trace.ts'

/** dsh-tools is the peer; import is deferred so a missing peer fails this scope only. */
const loadToolsApi = () => import('@deepseek-ai/dsh-tools')

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{
 *   ask: Function,
 *   take: Function,
 *   complete: Function,
 *   dispose: Function,
 * }} inbox
 */
export function attachAgent(ctx, inbox, options: { toolsApi?: Function } = {}) {
	const loadApi = typeof options.toolsApi === 'function' ? options.toolsApi : loadToolsApi
	ctx.inject(['tools'], (injected) => {
		const tools = injected.tools
		injected.effect(() => {
			let disposed = false
			let dispose
			void (async () => {
				try {
					const api = await loadApi()
					if (disposed) return
					dispose = registerIdeTools(tools, inbox, api)
					trace('HOST-TOOL scm_status registered (unconditional, no presence gate)')
				} catch (error) {
					if (!disposed) {
						reportPluginFault('L4/host-tools', error)
						injected.scope.dispose()
					}
				}
			})()
			return () => {
				disposed = true
				try { dispose?.() } catch (error) {
					reportPluginFault('L4/host-tools-dispose', error)
				}
			}
		}, 'dsh-ide: host tool')
	})

	ctx.effect(() => {
		try {
			installIdeAutoContext(ctx, inbox, trace)
		} catch (error) {
			reportPluginFault('L4/auto-context', error)
			throw error
		}
	}, 'dsh-ide: auto context')
}
