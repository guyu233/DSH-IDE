/**
 * `/dsh-ide/ide/office` — IDE document preview → DSH Host officeKit conversion bridge.
 *
 * POST { action: 'render', path, priority? } → { ok: true, pdf: <base64>, missingFonts, generation }
 * POST { action: 'generation' } → { ok: true, generation }
 *
 * Additive TF-10 bridge: no C1/C2/C3 envelope or error code changes. Same authorization as
 * startup / launch (editor or owner). LibreOffice stays in the DSH Host officeKit; the IDE
 * package carries no converter.
 */
import { sendJson } from './http.ts'
import { readJsonText } from './json-body.ts'
import { trace } from '../../shared/trace.ts'

function normalize(value) {
	return String(value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

/** Pick the live Session whose workspace root contains the requested absolute path. */
function findScope(hostCtx, path) {
	const sessions = hostCtx?.get?.('sessions')
	const list = typeof sessions?.list === 'function' ? sessions.list() : []
	const target = normalize(path)
	let best
	for (const session of list) {
		const cwd = session?.header?.cwd
		if (typeof cwd !== 'string' || cwd.length === 0) continue
		const root = normalize(cwd)
		if (target === root || target.startsWith(root + '/')) {
			if (best === undefined || root.length > normalize(best.workspaceRoot).length) {
				best = { sessionId: session.id, workspaceRoot: cwd }
			}
		}
	}
	if (best === undefined && list.length > 0) {
		const session = list[0]
		const cwd = session?.header?.cwd
		if (typeof cwd === 'string' && cwd.length > 0) best = { sessionId: session.id, workspaceRoot: cwd }
	}
	return best
}

/**
 * @param {{
 *   admitsLaunch: (req: unknown, peer: unknown) => boolean,
 *   hostCtx?: { get?: (name: string) => unknown },
 *   guard?: (req: unknown, res: unknown, peer: unknown, mode: 'post') => boolean,
 * }} deps
 */
export function createOfficeRouteHandlers(deps) {
	const { admitsLaunch, hostCtx } = deps

	function fail(res, status, code, message) {
		sendJson(res, status, { ok: false, code, message })
	}

	function handleOffice(req, res, peer) {
		if (!admitsLaunch(req, peer)) {
			trace(`office bridge forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'editor or owner access required' })
			return
		}
		if ((req.method ?? 'GET') !== 'POST') {
			sendJson(res, 405, { ok: false, error: 'POST only' })
			return
		}
		Promise.resolve(readJsonText(req, res)).then(async (text) => {
			if (text === undefined) return
			let body
			try {
				body = JSON.parse(text.length > 0 ? text : '{}')
			} catch {
				fail(res, 400, 'bad-request', 'request body must be JSON')
				return
			}
			const officeKit = hostCtx?.get?.('officeKit')
			if (officeKit === undefined) {
				fail(res, 503, 'office-unavailable', 'DSH Host officeKit is not available')
				return
			}
			const controller = new AbortController()
			const abort = () => controller.abort()
			res.on?.('close', abort)
			try {
				if (body?.action === 'generation') {
					const generation = officeKit.getGeneration(controller.signal)
					sendJson(res, 200, { ok: true, generation: String(generation) })
					return
				}
				if (body?.action !== 'render') {
					fail(res, 400, 'bad-request', 'action must be render or generation')
					return
				}
				const path = typeof body.path === 'string' ? body.path.trim() : ''
				if (path.length === 0) {
					fail(res, 400, 'bad-request', 'path is required')
					return
				}
				if (!/\.(doc|docx|ppt|pptx)$/i.test(path)) {
					fail(res, 400, 'unsupported-format', 'path must end in doc, docx, ppt, or pptx')
					return
				}
				const scope = findScope(hostCtx, path)
				if (scope === undefined) {
					fail(res, 503, 'office-unavailable', 'no live DSH session provides file authorization')
					return
				}
				const priority = body.priority === 'background' ? 'background' : 'foreground'
				const rendered = await officeKit.render(scope, path, priority, controller.signal)
				sendJson(res, 200, {
					ok: true,
					pdf: Buffer.from(rendered.data).toString('base64'),
					bytes: rendered.data.byteLength,
					missingFonts: Array.isArray(rendered.missingFonts) ? rendered.missingFonts : [],
					generation: String(rendered.generation),
					version: typeof rendered.version === 'string' ? rendered.version : undefined,
				})
			} catch (error) {
				const code = typeof error?.code === 'string' ? error.code : (typeof error?.details?.reason === 'string' ? error.details.reason : 'office-failed')
				const message = error instanceof Error ? error.message : String(error)
				trace(`office bridge failed code=${code} message=${message}`)
				const status = code === 'gateway/cancelled' ? 499 : code === 'office-unavailable' || code === 'unavailable' || code === 'busy' ? 503 : 500
				fail(res, status, code, message)
			} finally {
				res.off?.('close', abort)
			}
		}).catch((error) => {
			if (!res.headersSent) fail(res, 500, 'office-failed', error instanceof Error ? error.message : String(error))
			else res.end()
		})
	}

	return { handleOffice }
}
