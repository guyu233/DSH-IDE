/**
 * dsh-ide Host plugin — thin assembly only.
 *
 * Layers (boundaries must not cross):
 *   catalog/  L1 product entry in DSH pages (client + locale)
 *   launch/   L2 γ: install-time borrow + runtime CLI-only
 *   peer/     L3 EditorPeer session surface
 *   agent/    L4 ide.* tools + auto-context
 *   shared/   non-business helpers (trace)
 *
 * Ownership: inbox is created here and given to Peer + Agent (never hung on Launch).
 * Install prepare runs on apply (plugin enable) — not on menu click.
 */
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachAgent } from './agent/attach.mjs'
import { createInbox } from './agent/inbox.mjs'
import { createLaunchController } from './launch/controller.mjs'
import { attachPeer } from './peer/attach.mjs'
import { trace } from './shared/trace.mjs'

const here = dirname(fileURLToPath(import.meta.url))

export const name = 'dsh-ide'
export const inject = ['webServer', 'connection', 'connection.authentication']

export function apply(ctx, config = {}) {
	const launch = createLaunchController({
		pluginRoot: here,
		appDir: config.appDir,
		autoLaunch: config.autoLaunch === true,
	})
	trace(`apply start appDir=${launch.appDir ?? '(pending install)'} autoLaunch=${launch.autoLaunch}`)

	const inbox = createInbox()
	ctx.effect(() => () => inbox.dispose(), 'dsh-ide: inbox')

	ctx.effect(() => {
		void launch.install('apply').then((outcome) => {
			if (outcome.ok) {
				trace(`install ready appDir=${outcome.stamp?.appDir}`)
			} else {
				trace(`install failed: ${outcome.error}`)
			}
		})
		return undefined
	}, 'dsh-ide: install-prepare')

	attachPeer(ctx, launch, inbox)
	attachAgent(ctx, inbox)
	// autoLaunch fires from Peer onPeerReady only when ready-stamp is valid.
}
