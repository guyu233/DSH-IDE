/**
 * Open-in-app shaped `/dsh-ide/apps` + `/dsh-ide/launch`.
 * Same wire as official catalog routes; targets this plugin's IDE only.
 */
import {
	assertOpenDirectory,
	DSH_IDE_APP_ID,
	parseOpenBody,
	readBoundedBody,
} from '../lib/open-path.mjs'
import { trace } from '../lib/trace.mjs'
import { sendJson } from './http.mjs'

/**
 * @param {{
 *   admitsLaunch: (req: unknown, peer: unknown) => boolean,
 *   start: (reason: string, options?: { path?: string }) => Promise<Record<string, unknown>>,
 * }} deps
 */
export function createOpenRouteHandlers(deps) {
	const { admitsLaunch, start } = deps

	function handleApps(req, res, peer) {
		if (req.method !== 'GET') {
			sendJson(res, 405, { ok: false, error: 'GET only' })
			return
		}
		if (!admitsLaunch(req, peer)) {
			trace(`door apps forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
			return
		}
		sendJson(res, 200, { apps: [DSH_IDE_APP_ID] })
	}

	function handleLaunch(req, res, peer) {
		if (req.method !== 'POST') {
			sendJson(res, 405, { ok: false, error: 'POST only' })
			return
		}
		if (!admitsLaunch(req, peer)) {
			trace(`door launch forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
			return
		}
		const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
		if (essence !== 'application/json') {
			sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
			return
		}
		Promise.resolve(readBoundedBody(req)).then(async (text) => {
			if (text === null) {
				sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
				return
			}
			const parsed = parseOpenBody(text.length > 0 ? text : '{}')
			if (parsed === null) {
				sendJson(res, 400, {
					code: 'bad-request',
					message: 'request body must be JSON with string "app" and optional "path"',
				})
				return
			}
			if (parsed.app !== DSH_IDE_APP_ID) {
				sendJson(res, 400, { code: 'bad-request', message: `unknown or unavailable app: ${parsed.app}` })
				return
			}
			let path
			if (parsed.path) {
				const directory = await assertOpenDirectory(parsed.path)
				if (!directory.ok) {
					sendJson(res, directory.code === 'not-found' ? 404 : 400, {
						code: directory.code,
						message: directory.message,
					})
					return
				}
				path = directory.path
			}
			// Empty path = ensure running; `focus: true` = intentional bring-to-front.
			const outcome = await start('web', {
				...(path ? { path } : {}),
				forceFocus: parsed.focus === true,
			})
			if (outcome.ok) {
				sendJson(res, 200, {
					ok: true,
					reused: !!outcome.reused,
					path: path ?? null,
					phase: outcome.phase ?? null,
					pid: outcome.pid ?? null,
				})
			} else {
				sendJson(res, 502, {
					code: 'launch-failed',
					message: `failed to launch ${DSH_IDE_APP_ID}`,
					error: outcome.error ?? null,
				})
			}
		}).catch((error) => {
			trace(`door launch failed: ${error}`)
			sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
		})
	}

	return { handleApps, handleLaunch }
}
