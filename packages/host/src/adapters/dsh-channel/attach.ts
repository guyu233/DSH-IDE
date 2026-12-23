/**
 * L3 Peer attach: EditorPeer mount + ticketless discovery (Scheme D).
 *
 * Owns discovery publish, session control surface, inbox transport, and
 * host-exit cleanup with Launch. Does not spawn Electron or register model tools.
 */
import { createBridge } from './bridge.ts'
import { installEditorAccessPolicy } from './editor-access.ts'
import {
	clearCredential,
	clearEndpoint,
	writeCredential,
	writeEndpoint,
} from './endpoint.ts'
import { SESSION_PATHS } from './paths.ts'
import { createSession } from './session.ts'
import { whenWebServerPort } from './when-port.ts'
import { hostSafeCallback, reportPluginFault } from '../../shared/host-safe.ts'
import { trace } from '../../shared/trace.ts'

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{
 *   appDir: string | null,
 *   getState: () => object,
 *   getStartup: () => object,
 *   setStartup: (value: unknown) => object,
 *   start: (reason: string, options?: object) => Promise<object>,
 *   teardown: (reason: string) => void,
 *   getIdePid: () => number | null,
 *   borrowManifestPath: () => string,
 *   onPeerReady: () => void,
 *   installHostExitHooks: (onExit: () => void) => () => void,
 * }} launch
 * @param {{ ask: Function, take: Function, complete: Function, dispose: Function }} inbox
 */
export function attachPeer(ctx, launch, inbox, extras: { bridge?: any } = {}) {
	installEditorAccessPolicy(ctx, trace)
	const bridge = createBridge(trace)
	let lastPublishedPort = undefined

	function publishDiscovery(port) {
		if (typeof port !== 'number' || port <= 0) {
			throw /* plain-error: local invariant message text preserved (H21) */ new Error(`dsh-ide peer: invalid webServer.port ${port}`)
		}
		const credential = bridge.credential
		const peerId = bridge.peerId
		if (typeof credential !== 'string' || !peerId) {
			throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide peer: EditorPeer not mounted before publish')
		}
		writeEndpoint({
			version: 2,
			port,
			host: '127.0.0.1',
			peerId,
			instanceId: bridge.instanceId,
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
			instanceId: bridge.instanceId,
			updatedAt: new Date().toISOString(),
		})
		lastPublishedPort = port
		return true
	}

	/** Event/async safe: never let discovery errors escape to Host. */
	function tryPublishDiscovery(port) {
		try {
			return publishDiscovery(port)
		} catch (error) {
			reportPluginFault('L3/publishDiscovery', error, { detail: `port=${port}` })
			return false
		}
	}

	function clearDiscovery() {
		try {
			clearEndpoint(lastPublishedPort, bridge.instanceId)
			clearCredential(bridge.instanceId)
		} catch (error) {
			reportPluginFault('L3/clearDiscovery', error)
		}
		lastPublishedPort = undefined
	}

	function shutdown(reason) {
		let sequence
		try {
			sequence = launch.teardown(reason)
		} catch (error) {
			reportPluginFault('L3/teardown', error, { detail: reason })
		}
		clearDiscovery()
		void Promise.resolve(bridge.dispose()).catch((error) => {
			reportPluginFault('L3/bridge-dispose', error)
		})
		// Cordis awaits a returned promise from an effect disposer: the Q21
		// ladder (drain→flush→dispose→kill) must finish before the fiber settles.
		return sequence
	}

	ctx.effect(() => launch.installHostExitHooks(() => shutdown('host-exit')), 'dsh-ide: peer host exit')
	// The Launch controller belongs to the plugin lifetime, not to one
	// webServer/connection generation. It is torn down here, on the outer scope,
	// so an inject-scope flap can re-register the session without killing the
	// IDE or marking the controller permanently disposed.
	ctx.effect(() => () => shutdown('plugin-unload'), 'dsh-ide: peer teardown')

	ctx.inject(['webServer', 'connection', 'connection.authentication'], (inner) => {
		trace('webServer + connection injected')
		const connection = inner.connection
		const webServer = inner.webServer
		if (!connection || !webServer) {
			// Sync throw inside inject → Cordis fails this plugin enable only.
			throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide peer: webServer/connection missing after inject')
		}

		let mounted
		try {
			mounted = bridge.ensureMounted(connection)
		} catch (error) {
			reportPluginFault('L3/editor-peer-mount', error)
			throw /* plain-error: local invariant message text preserved (H21) */ new Error(`dsh-ide peer: EditorPeer mount failed (${error?.message ?? error})`, { cause: error })
		}
		if (!mounted) {
			throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide peer: EditorPeer mount failed')
		}

		const session = createSession({
			appDir: launch.appDir,
			bridge: extras.bridge,
			getState: launch.getState,
			getStartup: launch.getStartup,
			setStartup: launch.setStartup,
			start: async (reason, options) => {
				const outcome = await launch.start(reason, {
					...options,
					editorCredential: bridge.credential,
				})
				if (outcome.ok && lastPublishedPort !== undefined) {
					tryPublishDiscovery(lastPublishedPort)
				}
				return outcome
			},
			webServer,
			credentialMatches: bridge.credentialMatches,
			getCredential: () => bridge.credential,
			ensurePeer: () => bridge.ensureMounted(connection).peer,
			inbox,
			windowRegistry: launch.windows,
			getIdeSurfaceClosed: launch.getIdeSurfaceClosed,
			hostCtx: inner,
			processReport: (body) => (typeof launch.reportProcess === 'function'
				? launch.reportProcess(body)
				: { ok: false, error: 'process registry not attached' }),
		})

		// Scoped to the inject context: a webServer/connection flap re-runs this
		// callback, and only an inject-scoped effect is disposed before the next
		// session registration.
		inner.effect(() => {
			session.register()

			let published = false
			// whenWebServerPort may fire from queueMicrotask / listening — must not throw.
			const stopWatch = whenWebServerPort(webServer, hostSafeCallback('L3/discovery-port', (port) => {
				published = tryPublishDiscovery(port)
				if (published) {
					trace(`discovery published port=${port} peerId=${bridge.peerId}`)
					try {
						launch.onPeerReady()
					} catch (error) {
						reportPluginFault('L3/onPeerReady', error)
					}
				}
			}))

			return () => {
				try {
					stopWatch()
				} catch (error) {
					reportPluginFault('L3/stopWatch', error)
				}
				try {
					session.dispose()
				} catch (error) {
					reportPluginFault('L3/session-dispose', error)
				}
				// Service flap: withdraw this generation's discovery and EditorPeer so
				// the re-run mounts a fresh peer, but keep the Launch controller alive.
				clearDiscovery()
				void Promise.resolve(bridge.dispose()).catch((error) => {
					reportPluginFault('L3/bridge-dispose', error, { detail: published ? 'flap' : 'flap-unpublished' })
				})
			}
		})

		trace(`editor peer ready id=${String(bridge.peerId).slice(0, 8)}…`)
	})
}
