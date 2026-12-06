/**
 * L3 Peer attach: EditorPeer mount + ticketless discovery (Scheme D).
 *
 * Owns discovery publish, session control surface, inbox transport, and
 * host-exit cleanup with Launch. Does not spawn Electron or register model tools.
 */
import { createBridge } from './bridge.js'
import {
	clearCredential,
	clearEndpoint,
	writeCredential,
	writeEndpoint,
} from './endpoint.mjs'
import { SESSION_PATHS } from './paths.mjs'
import { createSession } from './session.mjs'
import { whenWebServerPort } from './when-port.mjs'
import { trace } from '../shared/trace.mjs'

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{
 *   appDir: string | null,
 *   autoLaunch: boolean,
 *   getState: () => object,
 *   start: (reason: string, options?: object) => Promise<object>,
 *   teardown: (reason: string) => void,
 *   getIdePid: () => number | null,
 *   borrowManifestPath: () => string,
 *   onPeerReady: () => void,
 *   installHostExitHooks: (onExit: () => void) => () => void,
 * }} launch
 * @param {{ ask: Function, take: Function, complete: Function, dispose: Function }} inbox
 */
export function attachPeer(ctx, launch, inbox) {
	const bridge = createBridge(trace)
	let lastPublishedPort = undefined

	function publishDiscovery(port) {
		if (typeof port !== 'number' || port <= 0) {
			throw new Error(`dsh-ide peer: invalid webServer.port ${port}`)
		}
		const credential = bridge.credential
		const peerId = bridge.peerId
		if (typeof credential !== 'string' || !peerId) {
			throw new Error('dsh-ide peer: EditorPeer not mounted before publish')
		}
		writeEndpoint({
			version: 2,
			port,
			host: '127.0.0.1',
			peerId,
			authScheme: 'DshEditor',
			renderPath: SESSION_PATHS.render,
			apiBase: '/api',
			assetBase: '/assets',
			wsPath: '/api/remote.mux',
			borrowManifest: launch.borrowManifestPath(),
			updatedAt: new Date().toISOString(),
			pid: process.pid,
			idePid: launch.getIdePid(),
		})
		writeCredential({
			credential,
			peerId,
			updatedAt: new Date().toISOString(),
		})
		lastPublishedPort = port
		return true
	}

	function clearDiscovery() {
		clearEndpoint(lastPublishedPort)
		clearCredential()
		lastPublishedPort = undefined
	}

	function shutdown(reason) {
		launch.teardown(reason)
		clearDiscovery()
		void bridge.dispose()
	}

	ctx.effect(() => launch.installHostExitHooks(() => shutdown('host-exit')), 'dsh-ide: peer host exit')

	ctx.inject(['webServer', 'connection', 'connection.authentication'], (inner) => {
		trace('webServer + connection injected')
		const connection = inner.connection
		const webServer = inner.webServer
		if (!connection || !webServer) {
			throw new Error('dsh-ide peer: webServer/connection missing after inject')
		}

		const mounted = bridge.ensureMounted(connection)
		if (!mounted) {
			throw new Error('dsh-ide peer: EditorPeer mount failed')
		}

		const session = createSession({
			appDir: launch.appDir,
			autoLaunch: launch.autoLaunch,
			getState: launch.getState,
			start: async (reason, options) => {
				const outcome = await launch.start(reason, {
					...options,
					editorCredential: bridge.credential,
				})
				if (outcome.ok && lastPublishedPort !== undefined) {
					publishDiscovery(lastPublishedPort)
				}
				return outcome
			},
			webServer,
			credentialMatches: bridge.credentialMatches,
			getCredential: () => bridge.credential,
			ensurePeer: () => bridge.ensureMounted(connection).peer,
			inbox,
		})

		ctx.effect(() => {
			session.register()

			let published = false
			const stopWatch = whenWebServerPort(webServer, (port) => {
				published = publishDiscovery(port)
				trace(`discovery published port=${port} peerId=${bridge.peerId}`)
				launch.onPeerReady()
			})

			return () => {
				stopWatch()
				session.dispose()
				shutdown(published ? 'plugin-unload' : 'plugin-unload-unpublished')
			}
		})

		trace(`editor peer ready id=${String(bridge.peerId).slice(0, 8)}…`)
	})
}
