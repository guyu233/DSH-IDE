/**
 * dsh-ide Host plugin — assembly only.
 *
 * Layers (boundaries must not cross):
 *   catalog/  L1 product entry in DSH pages (client + locale)
 *   launch/   L2 γ: apply-time borrow + runtime CLI-only
 *   peer/     L3 EditorPeer session surface
 *   agent/    L4 ide.* tools + auto-context
 *   shared/   non-business helpers (trace, host-safe faults, Host-package fallback)
 *
 * Ownership: inbox is created here and given to Peer + Agent (never hung on Launch).
 * Install prepare runs on apply (plugin enable) — not on menu click.
 *
 * Host isolation: plugin faults must never become Desktop Host uncaughtExceptions.
 * Sync throw from `apply` = Cordis enable failure (plugin-only). Async paths report
 * PLUGIN FAULT via shared/host-safe.mjs and keep DSH running.
 */
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachAgent } from './agent/attach.mjs'
import { createInbox } from './agent/inbox.mjs'
import { createLaunchController } from './launch/controller.mjs'
import { ensureHostPeers } from './launch/host-peers.mjs'
import { attachPeer } from './peer/attach.mjs'
import { formatPluginError, reportPluginFault } from './shared/host-safe.mjs'
import { trace } from './shared/trace.mjs'

const here = dirname(fileURLToPath(import.meta.url))

export const name = 'dsh-ide'
export const inject = ['webServer', 'connection', 'connection.authentication']
export { Config } from './config.mjs'

export function apply(ctx, config = {}) {
	const settings = config ?? {}
	const launch = createLaunchController({
		pluginRoot: here,
		appDir: settings.appDir,
	})
	const startup = launch.getStartup()
	trace(`apply start appDir=${launch.appDir ?? '(pending install)'} startup=${startup.target} launchIde=${startup.launchIde} source=${startup.source}`)

	// Wire Host peerDependencies into plugin node_modules before apply uses them.
	// Fail closed: missing peers ⇒ plugin must not load a half-working Agent surface.
	const peers = ensureHostPeers({ pluginRoot: here })
	if (!peers.ok) {
		const error = new Error(`dsh-ide: host peers required before apply (${peers.error})`)
		reportPluginFault('apply/host-peers', error)
		// Sync throw → Cordis disables this plugin only; Host keeps running.
		throw error
	}
	trace(`host peers ready: ${peers.linked.map((row) => `${row.name}:${row.action}`).join(',')}`)

	const inbox = createInbox()
	ctx.effect(() => () => {
		try {
			inbox.dispose()
		} catch (error) {
			reportPluginFault('apply/inbox-dispose', error)
		}
	}, 'dsh-ide: inbox')

	// IDE→Host: the editor surface closed. This is the fact `startupWindow: last`
	// resumes from; on platforms where the editor app outlives its last window,
	// process exit cannot carry it.
	ctx.effect(() => inbox.subscribeNotify((event) => {
		if (event?.kind !== 'ide.surface.closed') return
		launch.noteIdeSurfaceClosed()
	}), 'dsh-ide: surface-close notify')

	ctx.effect(() => {
		let disposed = false
		void launch.install('apply').then((outcome) => {
			if (disposed) return
			if (outcome.ok) {
				trace(`install ready appDir=${outcome.stamp?.appDir}`)
			} else {
				reportPluginFault('apply/install-prepare', new Error(String(outcome.error ?? 'install failed')))
			}
		}).catch((error) => {
			if (!disposed) reportPluginFault('apply/install-prepare', error)
		})
		return () => {
			disposed = true
		}
	}, 'dsh-ide: install-prepare')

	try {
		attachPeer(ctx, launch, inbox)
		attachAgent(ctx, inbox)
	} catch (error) {
		reportPluginFault('apply/attach', error)
		throw new Error(`dsh-ide: apply failed — ${formatPluginError(error).split('\n')[0]}`, { cause: error })
	}
}
