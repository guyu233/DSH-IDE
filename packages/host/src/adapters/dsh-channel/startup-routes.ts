/**
 * `/dsh-ide/startup` — startup-window policy wire.
 *
 * GET  → current policy (`target`, `lastSurface`, effective `launchIde`)
 * POST → { target: 'ide' | 'desktop' | 'last' }
 *
 * Same authorization model as launch: owner cookie or editor credential. The
 * policy itself is owned by Launch (one decision point), never duplicated here.
 */
import { sendJson } from './http.ts'
import { readJsonText } from './json-body.ts'
import { trace } from '../../shared/trace.ts'

const MAX_TARGET_LENGTH = 32

/**
 * @param {{
 *   admitsLaunch: (req: unknown, peer: unknown) => boolean,
 *   getStartup: () => Record<string, unknown>,
 *   setStartup: (value: unknown) => Record<string, unknown>,
 * }} deps
 */
export function createStartupRouteHandlers(deps) {
	const { admitsLaunch, getStartup, setStartup } = deps

	function handleStartup(req, res, peer) {
		if (!admitsLaunch(req, peer)) {
			trace(`startup policy forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'editor or owner access required' })
			return
		}
		const method = req.method ?? 'GET'
		if (method === 'GET') {
			try {
				sendJson(res, 200, { ok: true, ...getStartup() })
			} catch (error) {
				trace(`startup policy read failed: ${error}`)
				sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
			}
			return
		}
		if (method !== 'POST') {
			sendJson(res, 405, { ok: false, error: 'GET or POST only' })
			return
		}
		Promise.resolve(readJsonText(req, res)).then((text) => {
			if (text === undefined) return
			let body
			try {
				body = JSON.parse(text.length > 0 ? text : '{}')
			} catch {
				sendJson(res, 400, { code: 'bad-request', message: 'request body must be JSON' })
				return
			}
			const target = body?.target
			if (typeof target !== 'string' || target.length === 0 || target.length > MAX_TARGET_LENGTH) {
				sendJson(res, 400, {
					code: 'bad-request',
					message: 'request body must be JSON with string "target"',
				})
				return
			}
			const outcome = setStartup(target)
			if (!outcome?.ok) {
				sendJson(res, outcome?.code === 'bad-request' ? 400 : 500, {
					code: outcome?.code ?? 'write-failed',
					message: outcome?.error ?? 'startup target could not be saved',
				})
				return
			}
			sendJson(res, 200, { ok: true, ...outcome })
		}).catch((error) => {
			trace(`startup policy write failed: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
		})
	}

	return { handleStartup }
}
