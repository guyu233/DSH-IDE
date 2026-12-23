/**
 * AO-17 P0 — C1 window-registry routes (plan 33 §5.1):
 *   POST /dsh-ide/ide/window   — IDE main reports window lifecycle
 *   GET  /dsh-ide/ide/windows  — diagnostics snapshot of the registry
 *
 * The registry is pure kernel state; this adapter only authenticates (same
 * editor credential / owner as the other control routes), reads the JSON body
 * through the shared gate and maps outcomes to HTTP. Unknown ids and bad
 * payloads answer 400, never throw.
 */
import { sendJson } from './http.ts'
import { readJsonText } from './json-body.ts'

export function createWindowRouteHandlers(deps: { admitsLaunch: (req: any) => boolean, registry?: any, presence?: () => unknown }) {
	const { admitsLaunch, registry } = deps

	async function handleWindowEvent(req: any, res: any) {
		if (req.method !== 'POST') {
			sendJson(res, 405, { ok: false, error: 'POST only' })
			return
		}
		if (!admitsLaunch(req)) {
			sendJson(res, 401, { ok: false, error: 'unauthorized' })
			return
		}
		if (!registry || typeof registry.apply !== 'function') {
			sendJson(res, 503, { ok: false, error: 'window registry not attached' })
			return
		}
		const text = await readJsonText(req, res, { maxBytes: 64 * 1024 })
		if (text === undefined) return
		let body
		try { body = JSON.parse(text || '{}') } catch {
			sendJson(res, 400, { ok: false, error: 'invalid JSON' })
			return
		}
		let outcome
		try { outcome = registry.apply(body) } catch (error) {
			outcome = { ok: false, error: String(error?.message ?? error) }
		}
		sendJson(res, outcome?.ok === true ? 200 : 400, outcome ?? { ok: false })
	}

	function handleWindowsList(req: any, res: any) {
		if (req.method !== 'GET') {
			sendJson(res, 405, { ok: false, error: 'GET only' })
			return
		}
		if (!admitsLaunch(req)) {
			sendJson(res, 401, { ok: false, error: 'unauthorized' })
			return
		}
		const list = registry && typeof registry.list === 'function' ? registry.list() : []
		// AO-17 P0: transient per-window presence (inbox) alongside the window registry rows.
		const presence = typeof deps.presence === 'function' ? deps.presence() : undefined
		sendJson(res, 200, { ok: true, count: list.length, windows: list, ...(presence !== undefined ? { presence } : {}) })
	}

	return { handleWindowEvent, handleWindowsList }
}
