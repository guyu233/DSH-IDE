/**
 * Open-in-app shaped `/dsh-ide/apps` + `/dsh-ide/launch`.
 * Same wire as official catalog routes; targets this plugin's IDE only.
 *
 * Session serializes launch (reject-busy) — L2 no longer coalesces start.
 * L2 failures keep their phase/code; session does not flatten everything to 502.
 */
import {
	assertOpenDirectory,
	DSH_IDE_APP_ID,
	parseOpenBody,
} from './open-path.ts'
import { trace } from '../../shared/trace.ts'
import { sendJson } from './http.ts'
import { readJsonText } from './json-body.ts'

/**
 * Map L2 start failure → HTTP status + stable code (fail closed, no invent-ok).
 * @param {{ ok?: boolean, phase?: string, error?: string | null }} outcome
 */
export function mapLaunchFailure(outcome) {
	const error = typeof outcome?.error === 'string' && outcome.error.trim().length > 0
		? outcome.error.trim()
		: null
	const phase = typeof outcome?.phase === 'string' ? outcome.phase : null
	const text = error ?? ''

	if (phase === 'install-failed' || /install incomplete|IDE application not found|out\/cli\.js missing|Desktop version\/root changed|borrow materialize failed/i.test(text)) {
		return {
			status: 503,
			code: 'install-incomplete',
			message: error ?? 'dsh-ide install incomplete; reload plugin to repair',
			error,
			phase,
		}
	}

	if (/code\.lock missing|launcher exited|requires a live IDE|re-decide as cold/i.test(text)) {
		return {
			status: 502,
			code: 'launch-contract',
			// Surface the concrete L2 error — UI must not swallow it into a generic toast.
			message: error ?? `failed to launch ${DSH_IDE_APP_ID}`,
			error,
			phase,
		}
	}

	return {
		status: 502,
		code: 'launch-failed',
		message: error ?? `failed to launch ${DSH_IDE_APP_ID}`,
		error,
		phase,
	}
}

/**
 * @param {{
 *   admitsLaunch: (req: unknown, peer: unknown) => boolean,
 *   start: (reason: string, options?: { path?: string, forceFocus?: boolean }) => Promise<Record<string, unknown>>,
 * }} deps
 */
export function createOpenRouteHandlers(deps) {
	const { admitsLaunch, start, windowRegistry } = deps
	/** @type {Promise<unknown> | null} */
	let launchInFlight = null

	function handleApps(req, res, peer) {
		if (req.method !== 'GET') {
			sendJson(res, 405, { ok: false, error: 'GET only' })
			return
		}
		if (!admitsLaunch(req, peer)) {
			trace(`session apps forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'editor or owner access required' })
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
			trace(`session launch forbidden peer=${peer?.principal?.kind ?? 'none'}`)
			sendJson(res, 403, { code: 'forbidden', message: 'editor or owner access required' })
			return
		}
		if (launchInFlight) {
			sendJson(res, 409, {
				code: 'launch-busy',
				message: 'another launch is already in progress',
			})
			return
		}
		// The busy gate must be owned synchronously: reading the body is async, so
		// a second POST arriving during that window must still see the first in
		// flight and answer 409 instead of starting a second launch.
		const gate = { id: Symbol('launch') }
		launchInFlight = gate
		void (async () => {
			let outcome
			try {
				const text = await readJsonText(req, res)
				if (text === undefined) return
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
				// Empty path = ensure/focus; `focus: true` = intentional bring-to-front.
				// AO-17 P0 (plan 33 §5.4): multi-window launch. newWindow forces a second window;
				// background/focus:false asks the IDE to open without stealing focus; the
				// response carries the Host window registry's routed windowId (when known).
				outcome = await start('web', {
					...(path ? { path } : {}),
					forceFocus: parsed.focus === true,
					openSettings: parsed.openSettings === true,
					...(parsed.newWindow === true ? { newWindow: true } : {}),
					...(parsed.background === true ? { background: true } : {}),
				})
				if (outcome?.ok) {
					// AO-17 P0 (plan 33 §5.4): surface the routed windowId when the IDE main
					// registry already knows a ready window for this folder (or the focused one).
					let windowId = outcome.windowId
					if (!windowId && windowRegistry && typeof windowRegistry.route === 'function') {
						try {
							const routed = windowRegistry.route(path ? { workspace: path } : {}, { readOnlySafe: false })
							if (routed && routed.windowId) windowId = routed.windowId
						} catch { /* diagnostics only */ }
					}
					sendJson(res, 200, {
						ok: true,
						reused: !!outcome.reused,
						path: path ?? null,
						phase: outcome.phase ?? null,
						pid: outcome.pid ?? null,
						...(windowId ? { windowId } : {}),
					})
					return
				}
				const failure = mapLaunchFailure(outcome ?? {})
				sendJson(res, failure.status, {
					code: failure.code,
					message: failure.message,
					error: failure.error,
					phase: failure.phase,
				})
			} catch (error) {
				trace(`session launch failed: ${error}`)
				sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
			} finally {
				if (launchInFlight === gate) launchInFlight = null
			}
		})()
	}

	return { handleApps, handleLaunch }
}
