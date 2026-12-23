/**
 * EditorPeer control surface (Scheme D).
 *
 * Product routes: hello / render / routes / apps / launch / inbox / result.
 * Data plane (api / assets / mux / plugin web) goes Origin → Host directly with
 * editor credential — no `/dsh-ide/web` dual-forward, no 11-route Door reverse proxy.
 */
import { MAX_CONTROL_JSON_BODY_BYTES } from './body.ts'
import { authorizationHeader, presentedCredential } from './credential.ts'
import { trace } from '../../shared/trace.ts'
import { sendJson, writeFetchResponse } from './http.ts'
import { readJsonText } from './json-body.ts'
import { createOpenRouteHandlers } from './open-routes.ts'
import { createStartupRouteHandlers } from './startup-routes.ts'
import { createEditorAiRouteHandlers } from './editor-ai-routes.ts'
import { createOfficeRouteHandlers } from './office-routes.ts'
import { createWindowRouteHandlers } from './window-routes.ts'
import { createCommandBusRouteHandlers } from '../bridge/command-bus.ts'
import { SESSION_PATHS, isSessionPath } from './paths.ts'
import { unwrapWebServer } from './when-port.ts'

function pickHeaders(req, names) {
	const headers = new Headers()
	for (const name of names) {
		const value = req.headers?.[name]
		if (typeof value === 'string') headers.set(name, value)
	}
	return headers
}

/**
 * @param {{
 *   appDir: string | null,
 *   getState: () => object,
 *   start: (reason: string, options?: object) => Promise<object>,
 *   getStartup: () => {
 *     target: string,
 *     launchIde: boolean,
 *     source: string,
 *     lastSurface?: string | null,
 *     defaultTarget?: string,
 *   },
 *   setStartup: (value: unknown) => object,
 *   webServer: object,
 *   credentialMatches: (value: string | undefined) => boolean,
 *   getCredential: () => string | undefined,
 *   ensurePeer: () => object,
 *   inbox: { take: Function, complete: Function, notify?: Function },
 * }} options
 */
export function createSession(options) {
	const {
		appDir,
		getState,
		start,
		getStartup,
		setStartup,
		webServer,
		credentialMatches,
		getCredential,
		inbox,
		hostCtx,
	} = options
	const disposables = []

	function peer() {
		return options.ensurePeer()
	}

	function rawWebServer() {
		return unwrapWebServer(webServer)
	}

	function routeEntries(map) {
		if (!(map instanceof Map)) return []
		const entries = []
		for (const [path, route] of map) {
			if (isSessionPath(path)) continue
			entries.push({
				path,
				kind: route?.kind === 'prefix' ? 'prefix' : 'exact',
				resource: route !== null && typeof route === 'object' && 'resource' in route,
			})
		}
		return entries
	}

	function routeSnapshot() {
		const raw = rawWebServer()
		const upgrades = []
		if (raw.upgrades instanceof Map) {
			for (const path of raw.upgrades.keys()) {
				if (!isSessionPath(path)) upgrades.push({ path })
			}
		}
		const prefixes = routeEntries(raw.prefixes)
		// Host webServer often omits /assets; IDE Origin still serves it as data plane.
		if (!prefixes.some((row) => row.path === '/assets')) {
			prefixes.push({ path: '/assets', kind: 'prefix', resource: true })
		}
		return {
			version: 1,
			exact: routeEntries(raw.exact),
			prefixes,
			upgrades,
			fallback: raw.fallback !== undefined,
		}
	}

	function admits(req) {
		return credentialMatches(presentedCredential(req))
	}

	/**
	 * L1 catalog (page owner cookie) and IDE editor credential share launch.
	 */
	function admitsLaunch(req, peerScope) {
		return admits(req) || peerScope?.principal?.kind === 'owner' || peerScope?.principal?.kind === 'editor'
	}

	async function serveRender(req, res) {
		let scope
		const credential = getCredential()
		try {
			scope = peer()
		} catch (error) {
			trace(`session peer unavailable: ${error}`)
			sendJson(res, 503, { ok: false, error: 'peer not ready' })
			return
		}
		if (!scope || typeof credential !== 'string') {
			sendJson(res, 503, { ok: false, error: 'peer not ready' })
			return
		}
		const headers = pickHeaders(req, ['if-none-match', 'if-modified-since', 'accept'])
		headers.set('authorization', authorizationHeader(credential))
		try {
			const response = await webServer.readResource(new Request('http://127.0.0.1/', { method: req.method ?? 'GET', headers }), scope)
			if (response.status === 200 || response.status === 304) {
				writeFetchResponse(res, response)
				return
			}
			sendJson(res, response.status || 500, {
				ok: false,
				error: `host index unavailable (${response.status})`,
			})
		} catch (error) {
			trace(`session render resource failed: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
		}
	}

	function catchAsync(label, res, work) {
		Promise.resolve(work()).catch((error) => {
			trace(`session ${label} crash: ${error}`)
			if (!res.headersSent) sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
			else res.destroy()
		})
	}

	/**
	 * Read-only control routes answer GET/HEAD only. Without this gate a POST
	 * to `/hello` would succeed and a POST to `/render` would leak the Host
	 * index writer's own 405 through the peer — two different statuses for the
	 * same mistake.
	 */
	function requireReadMethod(req, res) {
		const method = req.method ?? 'GET'
		if (method === 'GET' || method === 'HEAD') return true
		sendJson(res, 405, { ok: false, error: 'GET or HEAD only' })
		return false
	}

	/**
	 * H20=A: the one route gate for the session control surface (auth + method +
	 * the same error response). 'read' = GET/HEAD only (method first), 'post' =
	 * POST only (auth first). The delegated handlers (startup / editor-ai / open
	 * routes / bus) keep their own identical gates.
	 */
	function guard(req, res, peerScope, mode: 'read' | 'post' | 'get'): boolean {
		if (mode === 'read') {
			if (!requireReadMethod(req, res)) return false
			if (!admitsLaunch(req, peerScope)) {
				sendJson(res, 401, { ok: false, error: 'unauthorized' })
				return false
			}
			return true
		}
		if (!admitsLaunch(req, peerScope)) {
			sendJson(res, 401, { ok: false, error: 'unauthorized' })
			return false
		}
		if (mode === 'get') {
			if ((req.method ?? 'GET') !== 'GET') {
				sendJson(res, 405, { ok: false, error: 'method not allowed' })
				return false
			}
			return true
		}
		if ((req.method ?? 'GET') !== 'POST') {
			sendJson(res, 405, { ok: false, error: 'method not allowed' })
			return false
		}
		return true
	}

	function register() {
		const add = (route) => disposables.push(webServer.register(route))

		add({
			kind: 'exact',
			path: SESSION_PATHS.hello,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'read')) return
				const launch = getState()
				const startup = getStartup()
				const launchIde = startup?.launchIde === true
				sendJson(res, 200, {
					ok: true,
					version: 2,
					appDir: launch.appDir ?? appDir ?? null,
					// Wire alias of startup.launchIde — never a raw row config flag.
					autoLaunch: launchIde,
					startup: {
						target: typeof startup?.target === 'string' ? startup.target : 'desktop',
						launchIde,
						source: typeof startup?.source === 'string' ? startup.source : 'default',
					},
					state: {
						phase: launch.phase,
						at: launch.at ?? null,
						reason: launch.reason ?? null,
						pid: launch.pid ?? null,
						error: launch.error ?? null,
						installOk: launch.installOk === true,
					},
					port: webServer.port ?? null,
					renderPath: SESSION_PATHS.render,
					apiBase: '/api',
					wsPath: '/api/remote.mux',
				})
			},
		})

		add({
			kind: 'exact',
			path: SESSION_PATHS.render,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'read')) return
				catchAsync('render', res, () => serveRender(req, res))
			},
		})

		add({
			kind: 'exact',
			path: SESSION_PATHS.routes,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'read')) return
				sendJson(res, 200, { ok: true, ...routeSnapshot() })
			},
		})

		const openRoutes = createOpenRouteHandlers({ admitsLaunch, start, windowRegistry: options.windowRegistry })
		add({
			kind: 'exact',
			path: SESSION_PATHS.apps,
			auth: 'required',
			handler: openRoutes.handleApps,
		})
		add({
			kind: 'exact',
			path: SESSION_PATHS.launch,
			auth: 'required',
			handler: openRoutes.handleLaunch,
		})

		const startupRoutes = createStartupRouteHandlers({ admitsLaunch, getStartup, setStartup })
		add({
			kind: 'exact',
			path: SESSION_PATHS.startup,
			auth: 'required',
			handler: startupRoutes.handleStartup,
		})

		const editorAiRoutes = createEditorAiRouteHandlers({ admitsLaunch })
		add({
			kind: 'exact',
			path: SESSION_PATHS.editorAi,
			auth: 'required',
			handler: editorAiRoutes.handleEditorAi,
		})

		const officeRoutes = createOfficeRouteHandlers({ admitsLaunch, hostCtx, guard })
		add({
			kind: 'exact',
			path: SESSION_PATHS.office,
			auth: 'required',
			handler: officeRoutes.handleOffice,
		})

		add({
			kind: 'exact',
			path: SESSION_PATHS.inbox,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'get')) return
				if (!inbox) {
					throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide session: inbox required (agent/peer assembly bug)')
				}
				let timeoutMs = 25_000
				let workerId
				try {
					const url = new URL(req.url ?? '', 'http://127.0.0.1')
					const raw = url.searchParams.get('timeoutMs')
					if (raw !== null) {
						const parsed = Number(raw)
						if (Number.isFinite(parsed) && parsed >= 1_000 && parsed <= 55_000) {
							timeoutMs = parsed
						}
					}
					const wid = url.searchParams.get('workerId')
					if (wid !== null && wid.trim().length > 0) workerId = wid.trim()
				} catch {
					/* keep default */
				}
				catchAsync('inbox', res, async () => {
					// AO-17 P0 (plan 33 §5.3): workerId ties the taken job to the worker that will answer it.
					const job = await inbox.take(timeoutMs, workerId !== undefined ? { workerId } : {})
					if (job === null) {
						sendJson(res, 200, { ok: true, job: null })
						return
					}
					const wire: Record<string, unknown> = {
						id: job.id,
						capability: job.capability,
						args: job.args,
					}
					if (job.target !== undefined) wire.target = job.target
					if (job.required !== undefined) wire.required = job.required
					sendJson(res, 200, { ok: true, job: wire })
				})
			},
		})

		add({
			kind: 'exact',
			path: SESSION_PATHS.result,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'post')) return
				if (!inbox) {
					throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide session: inbox required (agent/peer assembly bug)')
				}
				catchAsync('result', res, async () => {
					const text = await readJsonText(req, res, { maxBytes: MAX_CONTROL_JSON_BODY_BYTES })
					if (text === undefined) return
					let body
					try {
						body = JSON.parse(text || '{}')
					} catch {
						sendJson(res, 400, { ok: false, error: 'invalid JSON' })
						return
					}
					const outcome = inbox.complete(body)
					sendJson(res, outcome.ok ? 200 : 404, outcome)
				})
			},
		})

		add({
			kind: 'exact',
			path: SESSION_PATHS.notify,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'post')) return
				if (!inbox || typeof inbox.notify !== 'function') {
					throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide session: inbox.notify required (agent/peer assembly bug)')
				}
				catchAsync('notify', res, async () => {
					const text = await readJsonText(req, res, { maxBytes: MAX_CONTROL_JSON_BODY_BYTES })
					if (text === undefined) return
					let body
					try {
						body = JSON.parse(text || '{}')
					} catch {
						sendJson(res, 400, { ok: false, error: 'invalid JSON' })
						return
					}
					const outcome = inbox.notify(body)
					sendJson(res, outcome.ok ? 200 : 400, outcome)
				})
			},
		})

		add({
			kind: 'exact',
			path: SESSION_PATHS.process,
			auth: 'required',
			handler: (req, res, peerScope) => {
				if (!guard(req, res, peerScope, 'post')) return
				catchAsync('process', res, async () => {
					const text = await readJsonText(req, res, { maxBytes: MAX_CONTROL_JSON_BODY_BYTES })
					if (text === undefined) return
					let body
					try {
						body = JSON.parse(text || '{}')
					} catch {
						sendJson(res, 400, { ok: false, error: 'invalid JSON' })
						return
					}
					// W2 D1 channel: IDE main reports its child-process registry
					// (spawn/exit). Host fiber owns the table; unknown/missing
					// reporter (probe stubs) answers a structured 503, never throws.
					const report = typeof options.processReport === 'function'
						? options.processReport(body)
						: { ok: false, error: 'process registry not attached' }
					sendJson(res, report?.ok === true ? 200 : 400, report ?? { ok: false })
				})
			},
		})

		// W3 bridge bus: clientRequestSchema envelope in → serverResponseSchema out.
		const commandBus = options.bridge?.commandBusRouteHandlers
			? options.bridge.commandBusRouteHandlers(admitsLaunch)
			: createCommandBusRouteHandlers({ admitsLaunch, inbox, getIdeSurfaceClosed: options.getIdeSurfaceClosed })
		add({
			kind: 'exact',
			path: SESSION_PATHS.bus,
			auth: 'required',
			handler: commandBus.handleBus,
		})

		// AO-17 P0: per-window registry (C1). IDE main reports window lifecycle; Host
		// keeps the authoritative table for routing/capability dispatch.
		const windowRoutes = createWindowRouteHandlers({
			admitsLaunch: (req) => admitsLaunch(req, undefined),
			registry: options.windowRegistry,
			// AO-17 P0: per-window presence for diagnostics (same shape as inbox.presenceSnapshot()).
			presence: typeof inbox?.presenceSnapshot === 'function' ? () => inbox.presenceSnapshot() : undefined,
		})
		add({
			kind: 'exact',
			path: SESSION_PATHS.windowEvent,
			auth: 'required',
			handler: (req, res) => catchAsync('window-event', res, () => windowRoutes.handleWindowEvent(req, res)),
		})
		add({
			kind: 'exact',
			path: SESSION_PATHS.windowList,
			auth: 'required',
			handler: (req, res) => catchAsync('window-list', res, () => windowRoutes.handleWindowsList(req, res)),
		})

		trace(`editor session control routes registered (${disposables.length})`)
	}

	function dispose() {
		for (const disposable of disposables.splice(0)) {
			try {
				disposable()
			} catch (error) {
				trace(`session dispose failed: ${error}`)
			}
		}
	}

	return { register, dispose }
}
