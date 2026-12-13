/**
 * `/dsh-ide/editor-ai` — Tab / Inline Edit model slot wire.
 *
 * GET  → { tab, inlineEdit, kinds }
 * POST → partial update { tab?, inlineEdit? } (null clears a slot)
 *
 * Same authorization as startup / launch.
 */
import { sendJson } from './http.mjs'
import { readJsonText } from './json-body.mjs'
import { getEditorAiPolicy, writeEditorAiState } from './editor-ai-store.mjs'
import { trace } from '../shared/trace.mjs'

/**
 * @param {{
 *   admitsLaunch: (req: unknown, peer: unknown) => boolean,
 * }} deps
 */
export function createEditorAiRouteHandlers(deps) {
	const { admitsLaunch } = deps

	function handleEditorAi(req, res, peer) {
		if (!admitsLaunch(req, peer)) {
			trace(`editor-ai policy forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'editor or owner access required' })
			return
		}
		const method = req.method ?? 'GET'
		if (method === 'GET') {
			try {
				sendJson(res, 200, { ok: true, ...getEditorAiPolicy() })
			} catch (error) {
				trace(`editor-ai policy read failed: ${error}`)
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
			const outcome = writeEditorAiState(body)
			if (!outcome?.ok) {
				sendJson(res, outcome?.code === 'bad-request' ? 400 : 500, {
					code: outcome?.code ?? 'write-failed',
					message: outcome?.error ?? 'editor-ai slots could not be saved',
				})
				return
			}
			sendJson(res, 200, { ok: true, tab: outcome.tab, inlineEdit: outcome.inlineEdit })
		}).catch((error) => {
			trace(`editor-ai policy write failed: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
		})
	}

	return { handleEditorAi }
}
