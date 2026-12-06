import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAppDir, isAppDir } from './lib/app-dir.mjs'
import { borrowManifestPath, discoverDsh, stateRoot } from './lib/borrow/index.mjs'
import { launch, resolveLiveIdePid } from './lib/launch.mjs'
import { getIdePid, installHostExitHooks, killIdeTree, trackIde } from './lib/lifecycle.mjs'
import { decideOpenIde, shouldQuietLiveFocus } from './lib/open-ide.mjs'
import { createBridge } from './host/bridge.js'
import { clearEndpoint, createDoor, createTicket, writeEndpoint } from './host/door.js'
import { installIdeAutoContext } from './host/auto-context.mjs'
import { createInbox } from './host/inbox.mjs'
import { DOOR_PATHS } from './host/paths.mjs'
import { registerIdeTools } from './host/tools.js'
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
	const inbox = createInbox()
	ctx.effect(() => () => inbox.dispose(), 'dsh-ide: inbox')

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

	/** Folder paths known open in the live IDE (last launch + ide.context). */
	let ideFolders = []
	let lastPublishedPort = undefined
	let disposed = false
	/** Serialize Door launches; coalesce duplicate focus spam from Host. */
	let startInFlight = null
	let lastFocusAt = 0
	/** Only for intentional forceFocus; quiet polls never call OS focus. */
	const FOCUS_DEBOUNCE_MS = 8000

	function rememberIdeFolders(folders) {
		if (!Array.isArray(folders)) return
		const next = folders
			.map((row) => (typeof row === 'string' ? row : row?.path))
			.filter((p) => typeof p === 'string' && p.trim().length > 0)
			.map((p) => p.trim())
		if (next.length > 0) ideFolders = next
	}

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
			borrowManifest: borrowManifestPath(),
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
		ideFolders = []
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
		if (startInFlight) {
			trace(`start coalesce reason=${reason} (await in-flight)`)
			return startInFlight
		}
		startInFlight = runStart(reason, options).finally(() => {
			startInFlight = null
		})
		return startInFlight
	}

	async function runStart(reason, options = {}) {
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
		const forceFocus = options.forceFocus === true

		try {
			// Prefer live primary from code.lock (Cursor/VS Code), not a dead helper pid.
			const existingIdePid = resolveLiveIdePid(
				join(stateRoot(), 'vscode-data'),
				getIdePid() ?? state.pid,
			)
			const decision = decideOpenIde({
				live: !!existingIdePid,
				path,
				ideFolders,
			})
			// Quiet ensure-running: live + pathless without forceFocus → ack only.
			// Stops Host/web poll spam from stealing focus every few seconds.
			if (shouldQuietLiveFocus({ live: !!existingIdePid, kind: decision.kind, forceFocus })) {
				trace(`start quiet-ack reason=${reason} pid=${existingIdePid}`)
				return {
					ok: true,
					reused: true,
					kind: 'focus',
					path: path ?? null,
					...mark('running', reason, { pid: existingIdePid, error: null }),
				}
			}
			if (decision.kind === 'focus' && existingIdePid && forceFocus) {
				const now = Date.now()
				if (now - lastFocusAt < FOCUS_DEBOUNCE_MS) {
					trace(`start focus-debounce reason=${reason} pid=${existingIdePid}`)
					return {
						ok: true,
						reused: true,
						kind: 'focus',
						path: path ?? null,
						...mark('running', reason, { pid: existingIdePid, error: null }),
					}
				}
				lastFocusAt = now
			}
			const extraArgs = decision.kind === 'open-folder' || decision.kind === 'cold'
				? (decision.path ? [decision.path] : [])
				: []
			trace(`openIde decide reason=${reason} kind=${decision.kind} path=${decision.path ?? '(none)'} live=${!!existingIdePid}`)
			const result = await launch({
				root: found.root,
				version: found.version,
				appDir,
				extraArgs,
				existingIdePid,
				kind: decision.kind,
			})
			if (decision.path) rememberIdeFolders([decision.path, ...ideFolders])
			if (result.kind === 'focus' || decision.kind === 'focus') lastFocusAt = Date.now()
			trace(`${result.reused ? 'reused' : 'launched'} kind=${result.kind ?? decision.kind} pid=${result.pid} path=${path ?? '(none)'} runtime=${result.borrow?.runtimeDir ?? 'n/a'}`)
			const next = mark(result.reused ? 'running' : 'launched', reason, {
				pid: result.pid,
				runtime: result.borrow?.runtimeDir ?? state.runtime,
				userDataDir: result.userDataDir ?? state.userDataDir,
				error: null,
			})
			if (lastPublishedPort !== undefined) publishEndpoint(lastPublishedPort)
			return {
				ok: true,
				reused: !!result.reused,
				kind: result.kind ?? decision.kind,
				path: path ?? null,
				...next,
			}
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
			inbox,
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

	// Model tools + automatic context / post-edit diagnostics (§1.1).
	ctx.inject(['tools'], () => {
		ctx.effect(() => registerIdeTools(ctx, inbox), 'dsh-ide: ide tools')
		trace('ide.* tools registered')
	})
	ctx.effect(
		() => installIdeAutoContext(ctx, inbox, trace, {
			onFolders: (folders) => rememberIdeFolders(folders),
		}),
		'dsh-ide: auto context',
	)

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
