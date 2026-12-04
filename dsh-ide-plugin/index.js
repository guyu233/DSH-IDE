import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAppDir, isAppDir } from './lib/app-dir.mjs'
import { discoverDsh } from './lib/discover.mjs'
import { launch } from './lib/launch.mjs'
import { getIdePid, installHostExitHooks, isProcessAlive, killIdeTree, trackIde } from './lib/lifecycle.mjs'
import { createBridge } from './host/bridge.js'
import { clearEndpoint, createDoor, createTicket, writeEndpoint } from './host/door.js'
import { DOOR_PATHS } from './host/paths.mjs'
import { trace } from './lib/trace.mjs'

const here = dirname(fileURLToPath(import.meta.url))

export const name = 'dsh-ide'
export const inject = ['webServer', 'connection', 'connection.authentication']

export function apply(ctx, config = {}) {
	const appDir = resolveAppDir({ configured: config.appDir, pluginRoot: here })
	const autoLaunch = config.autoLaunch === true
	const ticket = createTicket()
	trace(`apply start appDir=${appDir} autoLaunch=${autoLaunch}`)

	const bridge = createBridge(ctx, trace, ticket)

	// Internal bookkeeping may carry runtime paths; hello only projects phase/pid/error.
	let state = {
		phase: 'idle',
		at: null,
		reason: null,
		pid: null,
		error: null,
		runtime: null,
		userDataDir: null,
	}

	let lastPublishedPort = undefined
	let disposed = false

	function mark(phase, reason, extra = {}) {
		state = {
			...state,
			phase,
			at: new Date().toISOString(),
			reason,
			...extra,
		}
		return state
	}

	function publishEndpoint(port) {
		if (typeof port !== 'number' || port <= 0) return false
		writeEndpoint({
			version: 1,
			port,
			host: '127.0.0.1',
			ticket,
			renderPath: DOOR_PATHS.render,
			apiBase: DOOR_PATHS.api,
			assetBase: DOOR_PATHS.asset,
			wsPath: DOOR_PATHS.ws,
			updatedAt: new Date().toISOString(),
			pid: process.pid,
			idePid: getIdePid() ?? state.pid ?? null,
		})
		lastPublishedPort = port
		return true
	}

	function teardown(reason) {
		if (disposed) return
		disposed = true
		trace(`teardown reason=${reason}`)
		killIdeTree(getIdePid() ?? state.pid, reason)
		trackIde(null)
		state = { ...state, pid: null, phase: state.phase === 'launched' ? 'stopped' : state.phase }
		clearEndpoint(lastPublishedPort)
		lastPublishedPort = undefined
	}

	ctx.effect(() => installHostExitHooks(() => teardown('host-exit')), 'dsh-ide: host exit hook')

	/**
	 * Open-in-app shaped start: optional absolute workspace `path` is appended
	 * to the IDE argv (same as open-in-app `launchArgs`).
	 */
	async function start(reason, options = {}) {
		if (disposed) return { ok: false, ...mark('failed', reason, { error: 'plugin is unloading' }) }
		if (!isAppDir(appDir)) {
			trace(`start failed: app dir invalid ${appDir}`)
			return { ok: false, ...mark('failed', reason, { error: `IDE application not found at ${appDir}` }) }
		}

		const found = discoverDsh()
		if (!found.root) {
			trace('start failed: DSH runtime not found')
			return {
				ok: false,
				...mark('failed', reason, { error: 'DSH runtime not found', tried: found.tried }),
			}
		}

		const path = typeof options.path === 'string' && options.path.trim()
			? options.path.trim()
			: undefined

		try {
			const existingIdePid = getIdePid() ?? state.pid
			const extraArgs = path ? [path] : []
			const result = await launch({
				root: found.root,
				version: found.version,
				appDir,
				extraArgs,
				existingIdePid: existingIdePid && isProcessAlive(existingIdePid) ? existingIdePid : null,
			})
			trace(`${result.reused ? 'reused' : 'launched'} pid=${result.pid} path=${path ?? '(none)'} runtime=${result.runtime?.dir ?? 'n/a'}`)
			const next = mark(result.reused ? 'running' : 'launched', reason, {
				pid: result.pid,
				runtime: result.runtime?.dir ?? state.runtime,
				userDataDir: result.userDataDir ?? state.userDataDir,
				error: null,
			})
			if (lastPublishedPort !== undefined) publishEndpoint(lastPublishedPort)
			return { ok: true, reused: !!result.reused, path: path ?? null, ...next }
		} catch (error) {
			trace(`start failed: ${error}`)
			return { ok: false, ...mark('failed', reason, { error: String(error?.message ?? error) }) }
		}
	}

	ctx.inject(['webServer', 'connection', 'connection.authentication'], (inner) => {
		trace('webServer + connection injected')
		const connection = inner.connection
		const webServer = inner.webServer
		const authentication = inner['connection.authentication']
		if (!connection || !webServer) {
			trace('door waiting: webServer/connection missing')
			return
		}

		const disposeAuthProvider = bridge.registerProvider(connection, authentication)
		if (!disposeAuthProvider) trace('auth provider unavailable')

		const door = createDoor(ctx, {
			ticket,
			appDir,
			autoLaunch,
			getState: () => state,
			start,
			webServer,
			ticketMatches: bridge.ticketMatches,
			ensurePeer: () => bridge.ensurePeer(connection),
			ensureHandler: () => bridge.ensureHandler(connection),
		})

		// Registration is tied to this plugin's lifetime: unload removes every
		// route, so a reload can never produce `duplicate prefix route`.
		ctx.effect(() => {
			door.register()

			let published = false
			let attempts = 0
			let timer
			const schedulePublish = () => {
				const port = webServer.port
				if (typeof port === 'number' && port > 0) {
					published = publishEndpoint(port)
					return
				}
				attempts += 1
				if (attempts === 40 || attempts % 120 === 0) {
					trace(`endpoint publish still waiting (attempt ${attempts}): webServer.port undefined`)
				}
				timer = setTimeout(schedulePublish, attempts < 40 ? 250 : 1000)
				timer.unref?.()
			}
			schedulePublish()

			return () => {
				disposeAuthProvider?.()
				if (timer) clearTimeout(timer)
				door.dispose()
				teardown(published ? 'plugin-unload' : 'plugin-unload-unpublished')
			}
		})

		trace(`door ready ticket=${ticket.slice(0, 6)}…`)
	})

	if (autoLaunch) {
		ctx.effect(() => {
			const timer = setTimeout(() => {
				void start('auto').catch((error) => trace(`auto launch failed: ${error}`))
			}, 1500)
			timer.unref?.()
			return () => clearTimeout(timer)
		}, 'dsh-ide: auto launch')
	}
}
