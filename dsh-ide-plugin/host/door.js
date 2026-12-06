/**
 * The Door: the single entrance between DSH and DSH-IDE.
 *
 * Everything the IDE is allowed to do goes through these routes. The door
 * authenticates with a ticket, forwards with the plugin's own owner peer, and
 * never hands out credentials. There is no second entrance.
 *
 * Endpoint persistence lives in `lib/endpoint.mjs`; ticket helpers in
 * `ticket.mjs`; JSON/pipe helpers in `http.mjs`; path table in `paths.mjs`.
 */
import { request as httpRequest } from 'node:http'
import {
	MAX_FORWARDED_BODY_BYTES,
	readBoundedBodyFromRequest,
} from '../lib/open-path.mjs'
import { trace } from '../lib/trace.mjs'
import { authorizationHeader, presentedTicket } from './ticket.mjs'
import { copyInboundHeaders, sendJson, writeFetchResponse } from './http.mjs'
import { createOpenRouteHandlers } from './open-routes.mjs'
import { DOOR_PATHS, isDoorPath } from './paths.mjs'

export { createTicket, presentedTicket } from './ticket.mjs'
export { writeEndpoint, clearEndpoint } from '../lib/endpoint.mjs'
export { DOOR_PATHS } from './paths.mjs'

/** Slice the path after a registered prefix; keep query string when present. */
function afterPrefix(url, prefix) {
	const query = url.indexOf('?')
	const path = query >= 0 ? url.slice(0, query) : url
	const suffix = query >= 0 ? url.slice(query) : ''
	return path.slice(prefix.length) + suffix
}

function pickHeaders(req, names) {
	const headers = new Headers()
	for (const name of names) {
		const value = req.headers?.[name]
		if (typeof value === 'string') headers.set(name, value)
	}
	return headers
}

export function createDoor(ctx, options) {
	const { ticket, appDir, autoLaunch, getState, start, webServer, ticketMatches, inbox } = options
	const disposables = []

	function peer() {
		return options.ensurePeer()
	}

	function fetchHandler() {
		return options.ensureHandler()
	}

	// `ctx.webServer` is a Cordis traceable proxy. The route tables live on the
	// real service object, which is reachable through the shared `original`
	// symbol (the same unwrap the third-party plugins use).
	function rawWebServer() {
		const original = Reflect.get(webServer, Symbol.for('cordis.original'))
		return original !== null && typeof original === 'object' ? original : webServer
	}

	function routeEntries(map) {
		if (!(map instanceof Map)) return []
		const entries = []
		for (const [path, route] of map) {
			if (isDoorPath(path)) continue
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
				if (!isDoorPath(path)) upgrades.push({ path })
			}
		}
		return {
			version: 1,
			exact: routeEntries(raw.exact),
			prefixes: routeEntries(raw.prefixes),
			upgrades,
			fallback: raw.fallback !== undefined,
		}
	}

	function findRoute(pathname) {
		const raw = rawWebServer()
		if (raw.exact instanceof Map) {
			const exact = raw.exact.get(pathname)
			if (exact !== undefined) return exact
		}
		if (!(raw.prefixes instanceof Map)) return undefined
		let best
		for (const [prefix, route] of raw.prefixes) {
			if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) continue
			if (best === undefined || prefix.length > best.prefix.length) best = { prefix, route }
		}
		return best?.route
	}

	// --- authentication ------------------------------------------------------

	function admits(req) {
		return ticketMatches(presentedTicket(req))
	}

	function guard(req, res) {
		if (admits(req)) return true
		sendJson(res, 401, { ok: false, error: 'unauthorized' })
		return false
	}

	/**
	 * Page "编辑器" and IDE ticket share the same rule as open-in-app:
	 * WebServer has already bound an owner Peer (session cookie, or our
	 * `DshIde <ticket>` auth provider). Do not rely on Origin===Host — Desktop
	 * often serves localhost vs 127.0.0.1 and that check returns unauthorized.
	 */
	function admitsLaunch(req, peer) {
		return admits(req) || peer?.principal?.kind === 'owner'
	}

	function withDoorAuth(headers) {
		headers.authorization = authorizationHeader(ticket)
		return headers
	}

	// --- forwarding -----------------------------------------------------------

	async function forwardApi(req, res, rest) {
		const scope = peer()
		const handler = fetchHandler()
		if (!scope || !handler) {
			sendJson(res, 503, { ok: false, error: 'door not ready' })
			return
		}

		const headers = withDoorAuth(copyInboundHeaders(req))
		const init = { method: req.method, headers }
		if (req.method !== 'GET' && req.method !== 'HEAD') {
			const body = await readBoundedBodyFromRequest(req, MAX_FORWARDED_BODY_BYTES)
			if (body === null) {
				sendJson(res, 413, { ok: false, error: 'request body is too large' })
				return
			}
			init.body = body
		}

		let response
		try {
			const url = new URL(`http://127.0.0.1/api${rest}`)
			response = await handler.fetch(new Request(url, init), scope)
		} catch (error) {
			trace(`door api failed ${req.method} ${rest}: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
			return
		}

		writeFetchResponse(res, response, { 'cache-control': 'no-store' })
	}

	/**
	 * Single path: Host `readResource` for the index. No disk template fallback.
	 */
	async function serveRender(req, res) {
		const scope = peer()
		if (!scope) {
			sendJson(res, 503, { ok: false, error: 'door not ready' })
			return
		}
		const headers = pickHeaders(req, ['if-none-match', 'if-modified-since', 'accept'])
		headers.set('authorization', authorizationHeader(ticket))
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
			trace(`door render resource failed: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
		}
	}

	async function serveResource(req, res, path) {
		const scope = peer()
		if (!scope) {
			sendJson(res, 503, { ok: false, error: 'door not ready' })
			return
		}
		const headers = pickHeaders(req, ['range', 'if-none-match', 'if-modified-since', 'accept'])
		headers.set('authorization', authorizationHeader(ticket))
		let response
		try {
			const url = new URL(`http://127.0.0.1${path}`)
			response = await webServer.readResource(new Request(url, { method: req.method ?? 'GET', headers }), scope)
		} catch (error) {
			trace(`door resource failed ${path}: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
			return
		}
		writeFetchResponse(res, response)
	}

	function prepareHostForward(req) {
		const port = webServer.port
		if (typeof port !== 'number') return undefined
		const origin = `http://127.0.0.1:${port}`
		const headers = withDoorAuth(copyInboundHeaders(req, {
			drop: ['authorization', 'origin', 'referer'],
		}))
		headers.host = `127.0.0.1:${port}`
		return { headers, port, origin }
	}

	/**
	 * Forward a matched handler route to the Host's real HTTP listener.
	 * `readResource` only serves resources GET/HEAD; plugin handler routes need
	 * the real dispatch table (bodies, SSE, redirects).
	 */
	function forwardHost(req, res, path) {
		const prepared = prepareHostForward(req)
		if (prepared === undefined) {
			sendJson(res, 503, { ok: false, error: 'door not ready' })
			return
		}
		const { headers, port, origin } = prepared
		const target = path.startsWith('/') ? path : `/${path}`
		if (target.startsWith(DOOR_PATHS.web)) {
			sendJson(res, 404, { ok: false, error: 'door route cannot forward into itself' })
			return
		}
		const upstream = httpRequest({
			host: '127.0.0.1',
			port,
			path: target,
			method: req.method ?? 'GET',
			headers,
		})
		let finished = false
		const close = () => {
			if (finished) return
			finished = true
			upstream.destroy()
		}
		req.on('aborted', close)
		res.on('close', close)
		upstream.on('response', (response) => {
			const outHeaders = { ...response.headers }
			delete outHeaders.connection
			delete outHeaders['transfer-encoding']
			delete outHeaders['keep-alive']
			const location = response.headers.location
			if (typeof location === 'string' && location.startsWith(origin)) {
				outHeaders.location = location.slice(origin.length) || '/'
			}
			res.writeHead(response.statusCode ?? 502, outHeaders)
			response.pipe(res)
		})
		upstream.on('error', (error) => {
			if (finished) return
			finished = true
			trace(`door web failed ${req.method} ${target}: ${error}`)
			if (!res.headersSent) sendJson(res, 502, { ok: false, error: String(error?.message ?? error) })
			else res.destroy()
		})
		req.pipe(upstream)
	}

	function serveWeb(req, res, rest) {
		const path = rest === '' ? '/' : rest
		let pathname
		try {
			pathname = new URL(`http://127.0.0.1${path}`).pathname
		} catch {
			sendJson(res, 400, { ok: false, error: 'invalid path' })
			return
		}
		const route = findRoute(pathname)
		if (route !== undefined && 'resource' in route) {
			serveResource(req, res, path)
			return
		}
		forwardHost(req, res, path)
	}

	/** WebSocket upgrade → Host `/api/remote.mux` with the door ticket. */
	function upgrade(req, socket, head) {
		if (!admits(req)) {
			socket.write('HTTP/1.1 401 Unauthorized\r\nconnection: close\r\n\r\n')
			socket.destroy()
			return
		}
		const port = webServer.port
		if (typeof port !== 'number') {
			socket.write('HTTP/1.1 503 Service Unavailable\r\nconnection: close\r\n\r\n')
			socket.destroy()
			return
		}
		const headers = { ...req.headers }
		for (const key of ['host', 'connection', 'upgrade', 'origin']) delete headers[key]
		headers.host = `127.0.0.1:${port}`
		headers.origin = `http://127.0.0.1:${port}`
		headers.connection = 'Upgrade'
		headers.upgrade = req.headers.upgrade ?? 'websocket'
		headers.authorization = authorizationHeader(ticket)

		const upstream = httpRequest({
			host: '127.0.0.1',
			port,
			path: '/api/remote.mux',
			method: 'GET',
			headers,
		})
		upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
			const lines = [`HTTP/1.1 ${response.statusCode} ${response.statusMessage ?? ''}`]
			for (let i = 0; i < response.rawHeaders.length; i += 2) {
				lines.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}`)
			}
			socket.write(`${lines.join('\r\n')}\r\n\r\n`)
			if (upstreamHead?.length) socket.write(upstreamHead)
			socket.pipe(upstreamSocket)
			upstreamSocket.pipe(socket)
			const close = () => {
				socket.destroy()
				upstreamSocket.destroy()
			}
			socket.on('error', close)
			upstreamSocket.on('error', close)
			socket.on('close', close)
			upstreamSocket.on('close', close)
		})
		upstream.on('response', (response) => {
			socket.write(`HTTP/1.1 ${response.statusCode} ${response.statusMessage ?? ''}\r\nconnection: close\r\n\r\n`)
			socket.destroy()
		})
		upstream.on('error', (error) => {
			trace(`door ws failed: ${error}`)
			socket.write('HTTP/1.1 502 Bad Gateway\r\nconnection: close\r\n\r\n')
			socket.destroy()
		})
		upstream.end()
	}

	function catchAsync(label, res, work) {
		Promise.resolve(work()).catch((error) => {
			trace(`door ${label} crash: ${error}`)
			if (!res.headersSent) sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
			else res.destroy()
		})
	}

	// --- routes ----------------------------------------------------------------

	function register() {
		const add = (route) => disposables.push(webServer.register(route))

		add({
			kind: 'exact',
			path: DOOR_PATHS.hello,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				const launch = getState()
				// Wire matches IDE `IDshLaunchState` — no runtime/userData internals.
				sendJson(res, 200, {
					ok: true,
					version: 1,
					appDir,
					autoLaunch,
					state: {
						phase: launch.phase,
						at: launch.at ?? null,
						reason: launch.reason ?? null,
						pid: launch.pid ?? null,
						error: launch.error ?? null,
					},
					port: webServer.port ?? null,
					renderPath: DOOR_PATHS.render,
					apiBase: DOOR_PATHS.api,
					wsPath: DOOR_PATHS.ws,
				})
			},
		})

		add({
			kind: 'exact',
			path: DOOR_PATHS.render,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				catchAsync('render', res, () => serveRender(req, res))
			},
		})

		add({
			kind: 'prefix',
			path: DOOR_PATHS.asset,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				const url = req.url ?? ''
				const query = url.indexOf('?')
				const rest = query >= 0 ? url.slice(DOOR_PATHS.asset.length, query) : url.slice(DOOR_PATHS.asset.length)
				catchAsync('asset', res, () => serveResource(req, res, rest.startsWith('/') ? rest : `/${rest}`))
			},
		})

		add({
			kind: 'prefix',
			path: DOOR_PATHS.api,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				const rest = afterPrefix(req.url ?? '', DOOR_PATHS.api)
				catchAsync('api', res, () => forwardApi(req, res, rest))
			},
		})

		add({
			kind: 'exact',
			path: DOOR_PATHS.routes,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				sendJson(res, 200, { ok: true, ...routeSnapshot() })
			},
		})

		add({
			kind: 'prefix',
			path: DOOR_PATHS.web,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				const rest = (req.url ?? '').slice(DOOR_PATHS.web.length)
				catchAsync('web', res, () => serveWeb(req, res, rest))
			},
		})

		const openRoutes = createOpenRouteHandlers({ admitsLaunch, start })
		add({
			kind: 'exact',
			path: DOOR_PATHS.apps,
			auth: 'required',
			handler: openRoutes.handleApps,
		})
		add({
			kind: 'exact',
			path: DOOR_PATHS.launch,
			auth: 'required',
			handler: openRoutes.handleLaunch,
		})

		// Reverse channel: IDE long-polls for Host tool work, then posts results.
		add({
			kind: 'exact',
			path: DOOR_PATHS.inbox,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				if ((req.method ?? 'GET') !== 'GET') {
					sendJson(res, 405, { ok: false, error: 'method not allowed' })
					return
				}
				if (!inbox) {
					sendJson(res, 503, { ok: false, error: 'inbox unavailable' })
					return
				}
				let timeoutMs = 25_000
				try {
					const url = new URL(req.url ?? '', 'http://127.0.0.1')
					const raw = url.searchParams.get('timeoutMs')
					if (raw !== null) {
						const parsed = Number(raw)
						if (Number.isFinite(parsed) && parsed >= 1_000 && parsed <= 55_000) {
							timeoutMs = parsed
						}
					}
				} catch {
					/* keep default */
				}
				catchAsync('inbox', res, async () => {
					const job = await inbox.take(timeoutMs)
					if (job === null) {
						sendJson(res, 200, { ok: true, job: null })
						return
					}
					sendJson(res, 200, {
						ok: true,
						job: {
							id: job.id,
							capability: job.capability,
							args: job.args,
						},
					})
				})
			},
		})

		add({
			kind: 'exact',
			path: DOOR_PATHS.result,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				if ((req.method ?? 'GET') !== 'POST') {
					sendJson(res, 405, { ok: false, error: 'method not allowed' })
					return
				}
				if (!inbox) {
					sendJson(res, 503, { ok: false, error: 'inbox unavailable' })
					return
				}
				catchAsync('result', res, async () => {
					const raw = await readBoundedBodyFromRequest(req, MAX_FORWARDED_BODY_BYTES)
					if (raw === null) {
						sendJson(res, 413, { ok: false, error: 'request body is too large' })
						return
					}
					let body
					try {
						body = JSON.parse(raw.toString('utf8') || '{}')
					} catch {
						sendJson(res, 400, { ok: false, error: 'invalid JSON' })
						return
					}
					const outcome = inbox.complete(body)
					sendJson(res, outcome.ok ? 200 : 404, outcome)
				})
			},
		})

		disposables.push(webServer.registerUpgrade({
			path: DOOR_PATHS.ws,
			// Door verifies its own ticket inside `upgrade`. Host default upgrade
			// policy demands Host auth token; the IDE renderer never has it.
			auth: 'anonymous',
			handler: (req, socket, head) => upgrade(req, socket, head),
		}))

		trace(`door routes registered (${disposables.length})`)
	}

	function dispose() {
		for (const disposable of disposables.splice(0)) {
			try {
				disposable()
			} catch (error) {
				trace(`door dispose failed: ${error}`)
			}
		}
	}

	return { register, dispose, ticket, peer }
}
