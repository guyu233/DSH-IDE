import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { request as httpRequest } from 'node:http'
import { Readable } from 'node:stream'
import {
	assertOpenDirectory,
	DSH_IDE_APP_ID,
	MAX_FORWARDED_BODY_BYTES,
	parseOpenBody,
	readBoundedBody,
	readBoundedBodyFromRequest,
} from '../lib/open-path.mjs'
import { trace } from '../lib/trace.mjs'

export { trace }

/**
 * The Door: the single entrance between DSH and DSH-IDE.
 *
 * Everything the IDE is allowed to do goes through these routes. The door
 * authenticates with a ticket, forwards with the plugin's own owner peer, and
 * never hands out credentials. There is no second entrance.
 */

export const DOOR_PATHS = {
	hello: '/dsh-ide/hello',
	render: '/dsh-ide/render',
	asset: '/dsh-ide/asset',
	api: '/dsh-ide/api',
	web: '/dsh-ide/web',
	routes: '/dsh-ide/routes',
	ws: '/dsh-ide/ws',
	/** Open-in-app shaped availability (always this plugin's IDE when Host is ready). */
	apps: '/dsh-ide/apps',
	/**
	 * Open-in-app shaped launch: POST `{ "app": "dsh-ide", "path": "<abs dir>" }`.
	 * Same role as official `/open-in-app/open`, targeting this plugin's IDE.
	 */
	launch: '/dsh-ide/launch',
}

const ENDPOINT_FILE = join(homedir(), '.dsh', 'dsh-ide-endpoint.json')

export function createTicket() {
	// Stable for the life of one DSH process: the IDE keeps one connection.
	return randomBytes(24).toString('hex')
}

function json(res, status, body) {
	if (res.headersSent || res.writableEnded) return
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
	})
	res.end(JSON.stringify(body))
}

function headerValue(req, name) {
	const raw = req.headers?.[name]
	if (Array.isArray(raw)) return raw[0]
	return typeof raw === 'string' ? raw : undefined
}

/** Accepts only `authorization: DshIde <ticket>` — never a query ticket. */
export function presentedTicket(req) {
	const auth = headerValue(req, 'authorization')
	if (typeof auth === 'string' && auth.startsWith('DshIde ')) {
		return auth.slice('DshIde '.length).trim()
	}
	return undefined
}

export function writeEndpoint(facts) {
	mkdirSync(dirname(ENDPOINT_FILE), { recursive: true })
	const file = ENDPOINT_FILE
	writeFileSync(file, `${JSON.stringify(facts, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
	try {
		chmodSync(file, 0o600)
	} catch {}
	trace(`endpoint written port=${facts.port}`)
}

export function clearEndpoint(expectPort) {
	try {
		const current = JSON.parse(readFileSync(ENDPOINT_FILE, 'utf8'))
		if (expectPort === undefined || current.port === expectPort) {
			unlinkSync(ENDPOINT_FILE)
		}
	} catch {}
}

export function createDoor(ctx, options) {
	const { ticket, appDir, autoLaunch, getState, start, connection, webServer, ticketMatches } = options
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

	function isDoorPath(path) {
		for (const doorPath of Object.values(DOOR_PATHS)) {
			if (path === doorPath || path.startsWith(`${doorPath}/`)) return true
		}
		return false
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
		return ticketMatches ? ticketMatches(presentedTicket(req)) : presentedTicket(req) === ticket
	}

	function guard(req, res) {
		if (admits(req)) return true
		json(res, 401, { ok: false, error: 'unauthorized' })
		return false
	}

	/**
	 * Page "编辑器" and IDE ticket share the same rule as open-in-app:
	 * WebServer has already bound an owner Peer (session cookie, or our
	 * `DshIde <ticket>` auth provider). Do not rely on Origin===Host — Desktop
	 * often serves localhost vs 127.0.0.1 and that check returns unauthorized.
	 */
	function admitsOwner(peer) {
		return peer?.principal?.kind === 'owner'
	}

	/** Ticket from the IDE process, or owner Peer from the Harness page session. */
	function admitsLaunch(req, peer) {
		return admits(req) || admitsOwner(peer)
	}

	// --- forwarding -----------------------------------------------------------

	async function forwardApi(req, res, rest) {
		const scope = peer()
		const handler = fetchHandler()
		if (!scope || !handler) {
			json(res, 503, { ok: false, error: 'door not ready' })
			return
		}

		const headers = {}
		for (const [key, value] of Object.entries(req.headers)) {
			if (key === 'host' || key === 'connection' || key === 'content-length') continue
			if (Array.isArray(value)) headers[key] = value.join(',')
			else if (typeof value === 'string') headers[key] = value
		}
		// The door speaks for its owner peer; the ticket is already spent.
		headers.authorization = `DshIde ${ticket}`

		const init = { method: req.method, headers }
		if (req.method !== 'GET' && req.method !== 'HEAD') {
			const body = await readBoundedBodyFromRequest(req, MAX_FORWARDED_BODY_BYTES)
			if (body === null) {
				json(res, 413, { ok: false, error: 'request body is too large' })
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
			json(res, 500, { ok: false, error: String(error?.message ?? error) })
			return
		}

		const outHeaders = {}
		for (const [key, value] of response.headers.entries()) {
			if (key === 'transfer-encoding' || key === 'connection' || key === 'content-encoding') continue
			outHeaders[key] = value
		}
		outHeaders['cache-control'] = 'no-store'
		res.writeHead(response.status, outHeaders)
		if (!response.body) {
			res.end()
			return
		}
		Readable.fromWeb(response.body).pipe(res)
	}

	function hostIndexTemplate() {
		// Dist fallback is off by default (control-plane contract). Opt in with
		// DSH_IDE_ALLOW_DIST_FALLBACK=1 only when Host readResource is unavailable.
		if (process.env.DSH_IDE_ALLOW_DIST_FALLBACK !== '1') {
			return undefined
		}
		const resourcesPath = process.resourcesPath ?? join(dirname(process.execPath), 'resources')
		const candidates = [
			join(resourcesPath, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist', 'index.html'),
			join(resourcesPath, 'app', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist', 'index.html'),
			join(process.cwd(), 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist', 'index.html'),
		]
		for (const candidate of candidates) {
			try {
				return readFileSync(candidate, 'utf8')
			} catch {
				// Try the next layout.
			}
		}
		return undefined
	}

	/**
	 * The Host's index resource rejects with 400 when its page Peer has been
	 * aborted (for example after the desktop window reconnects). The raw dist
	 * index is still readable; render it through the same WebServer injection
	 * point so the official boot table remains authoritative.
	 */
	async function serveRender(req, res) {
		const scope = peer()
		if (!scope) {
			json(res, 503, { ok: false, error: 'door not ready' })
			return
		}
		const headers = new Headers()
		for (const name of ['if-none-match', 'if-modified-since', 'accept']) {
			const value = req.headers?.[name]
			if (typeof value === 'string') headers.set(name, value)
		}
		headers.set('authorization', `DshIde ${ticket}`)
		try {
			const response = await webServer.readResource(new Request('http://127.0.0.1/', { method: req.method ?? 'GET', headers }), scope)
			if (response.status === 200 || response.status === 304) {
				const outHeaders = {}
				for (const [key, value] of response.headers.entries()) {
					if (key === 'transfer-encoding' || key === 'connection' || key === 'content-encoding') continue
					outHeaders[key] = value
				}
				res.writeHead(response.status, outHeaders)
				if (!response.body) {
					res.end()
					return
				}
				Readable.fromWeb(response.body).pipe(res)
				return
			}
		} catch (error) {
			trace(`door render resource failed: ${error}`)
		}

		const template = hostIndexTemplate()
		if (template === undefined) {
			json(res, 500, { ok: false, error: 'host index template not found' })
			return
		}
		const html = await webServer.renderIndex(template, scope)
		res.writeHead(200, {
			'content-type': 'text/html; charset=utf-8',
			'cache-control': 'no-cache',
		})
		res.end(html)
	}

	async function serveResource(req, res, path) {
		const scope = peer()
		if (!scope) {
			json(res, 503, { ok: false, error: 'door not ready' })
			return
		}
		const headers = new Headers()
		for (const name of ['range', 'if-none-match', 'if-modified-since', 'accept']) {
			const value = req.headers?.[name]
			if (typeof value === 'string') headers.set(name, value)
		}
		headers.set('authorization', `DshIde ${ticket}`)
		let response
		try {
			const url = new URL(`http://127.0.0.1${path}`)
			response = await webServer.readResource(new Request(url, { method: req.method ?? 'GET', headers }), scope)
		} catch (error) {
			trace(`door resource failed ${path}: ${error}`)
			json(res, 500, { ok: false, error: String(error?.message ?? error) })
			return
		}
		const outHeaders = {}
		for (const [key, value] of response.headers.entries()) {
			if (key === 'transfer-encoding' || key === 'connection' || key === 'content-encoding') continue
			outHeaders[key] = value
		}
		res.writeHead(response.status, outHeaders)
		if (!response.body) {
			res.end()
			return
		}
		Readable.fromWeb(response.body).pipe(res)
	}

	function copyForwardHeaders(req) {
		const headers = {}
		for (const [key, value] of Object.entries(req.headers)) {
			if (value === undefined) continue
			if (key === 'host' || key === 'connection' || key === 'authorization' || key === 'origin' || key === 'referer') continue
			if (key.startsWith('sec-fetch-')) continue
			if (key === 'transfer-encoding') continue
			headers[key] = Array.isArray(value) ? value : value
		}
		const port = webServer.port
		if (typeof port !== 'number') return undefined
		const origin = `http://127.0.0.1:${port}`
		headers.host = `127.0.0.1:${port}`
		headers.authorization = `DshIde ${ticket}`
		return { headers, port, origin }
	}

	/**
	 * Forward a matched handler route to the Host's real HTTP listener.
	 *
	 * `readResource` only serves resources and only GET/HEAD; plugin routes
	 * registered with `webServer.register({ handler })` need the real dispatch
	 * table, including PUT/PATCH/DELETE bodies, SSE, redirects and custom headers.
	 */
	function forwardHost(req, res, path) {
		const prepared = copyForwardHeaders(req)
		if (prepared === undefined) {
			json(res, 503, { ok: false, error: 'door not ready' })
			return
		}
		const { headers, port, origin } = prepared
		const target = path.startsWith('/') ? path : `/${path}`
		if (target.startsWith(DOOR_PATHS.web)) {
			json(res, 404, { ok: false, error: 'door route cannot forward into itself' })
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
			if (!res.headersSent) json(res, 502, { ok: false, error: String(error?.message ?? error) })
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
			json(res, 400, { ok: false, error: 'invalid path' })
			return
		}
		const route = findRoute(pathname)
		if (route !== undefined && 'resource' in route) {
			serveResource(req, res, path)
			return
		}
		forwardHost(req, res, path)
	}

	/**
	 * WebSocket upgrade, forwarded to the Host's own mux with the door ticket.
	 * The IDE only ever sees `/dsh-ide/ws`.
	 */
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
		headers.authorization = `DshIde ${ticket}`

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

	// --- routes ----------------------------------------------------------------

	function register() {
		const add = (route) => disposables.push(webServer.register(route))

		add({
			kind: 'exact',
			path: DOOR_PATHS.hello,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				json(res, 200, {
					ok: true,
					version: 1,
					appDir,
					autoLaunch,
					state: getState(),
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
				Promise.resolve(serveRender(req, res)).catch((error) => {
					trace(`door render crash: ${error}`)
					if (!res.headersSent) json(res, 500, { ok: false, error: String(error?.message ?? error) })
					else res.destroy()
				})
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
				const path = query >= 0 ? url.slice(DOOR_PATHS.asset.length, query) : url.slice(DOOR_PATHS.asset.length)
				serveResource(req, res, path.startsWith('/') ? path : `/${path}`)
			},
		})

		add({
			kind: 'prefix',
			path: DOOR_PATHS.api,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				const url = req.url ?? ''
				const query = url.indexOf('?')
				const path = query >= 0 ? url.slice(0, query) : url
				const suffix = query >= 0 ? url.slice(query) : ''
				const rest = path.slice(DOOR_PATHS.api.length) + suffix
				Promise.resolve(forwardApi(req, res, rest)).catch((error) => {
					trace(`door api crash: ${error}`)
					json(res, 500, { ok: false, error: String(error?.message ?? error) })
				})
			},
		})

		add({
			kind: 'exact',
			path: DOOR_PATHS.routes,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				json(res, 200, { ok: true, ...routeSnapshot() })
			},
		})

		add({
			kind: 'prefix',
			path: DOOR_PATHS.web,
			auth: 'anonymous',
			handler: (req, res) => {
				if (!guard(req, res)) return
				const url = req.url ?? ''
				const rest = url.slice(DOOR_PATHS.web.length)
				Promise.resolve(serveWeb(req, res, rest)).catch((error) => {
					trace(`door web crash: ${error}`)
					if (!res.headersSent) json(res, 500, { ok: false, error: String(error?.message ?? error) })
					else res.destroy()
				})
			},
		})

		add({
			kind: 'exact',
			path: DOOR_PATHS.apps,
			// Same as open-in-app apps route: authenticated owner Peer required.
			auth: 'required',
			handler: (req, res, peer) => {
				if (req.method !== 'GET') {
					json(res, 405, { ok: false, error: 'GET only' })
					return
				}
				if (!admitsLaunch(req, peer)) {
					trace(`door apps forbidden peer=${peer?.principal?.kind ?? 'none'}`)
					json(res, 403, { code: 'forbidden', message: 'owner access required' })
					return
				}
				// Same payload shape as GET /open-in-app/apps.
				json(res, 200, { apps: [DSH_IDE_APP_ID] })
			},
		})

		add({
			kind: 'exact',
			path: DOOR_PATHS.launch,
			// Same as open-in-app open route: page session owner Peer (or IDE ticket).
			auth: 'required',
			handler: (req, res, peer) => {
				if (req.method !== 'POST') {
					json(res, 405, { ok: false, error: 'POST only' })
					return
				}
				if (!admitsLaunch(req, peer)) {
					trace(`door launch forbidden peer=${peer?.principal?.kind ?? 'none'} hasTicket=${admits(req)}`)
					json(res, 403, { code: 'forbidden', message: 'owner access required' })
					return
				}
				const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
				if (essence !== 'application/json') {
					json(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
					return
				}
				Promise.resolve(readBoundedBody(req)).then(async (text) => {
					if (text === null) {
						json(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
						return
					}
					const parsed = parseOpenBody(text.length > 0 ? text : '{}')
					if (parsed === null) {
						json(res, 400, {
							code: 'bad-request',
							message: 'request body must be JSON with string "app" and optional "path"',
						})
						return
					}
					if (parsed.app !== DSH_IDE_APP_ID) {
						json(res, 400, { code: 'bad-request', message: `unknown or unavailable app: ${parsed.app}` })
						return
					}
					let workspacePath
					if (parsed.path) {
						const directory = await assertOpenDirectory(parsed.path)
						if (!directory.ok) {
							json(res, directory.code === 'not-found' ? 404 : 400, {
								code: directory.code,
								message: directory.message,
							})
							return
						}
						workspacePath = directory.path
					}
					// Empty path = focus-only (bring IDE forward / reuse window).
					const outcome = await start('web', workspacePath ? { path: workspacePath } : {})
					if (outcome.ok) {
						json(res, 200, { ok: true, reused: !!outcome.reused, path: workspacePath ?? null, ...outcome })
					} else {
						json(res, 502, {
							code: 'launch-failed',
							message: `failed to launch ${DSH_IDE_APP_ID}`,
							error: outcome.error ?? null,
						})
					}
				}).catch((error) => {
					trace(`door launch failed: ${error}`)
					json(res, 500, { ok: false, error: String(error?.message ?? error) })
				})
			},
		})

		disposables.push(webServer.registerUpgrade({
			path: DOOR_PATHS.ws,
			// The door verifies its own ticket inside `upgrade`. Without this,
			// the Host's default upgrade policy demands the Host auth token,
			// which the IDE renderer never has.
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
