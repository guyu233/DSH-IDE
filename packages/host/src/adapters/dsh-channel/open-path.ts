/**
 * L3 Peer: open-in-app shaped body parse + directory assert for `/dsh-ide/launch`.
 * HTTP status vocabulary stays here (Peer), not in Launch.
 */
import { isAbsolute } from 'node:path'
import { stat } from 'node:fs/promises'

/** Catalog id for this plugin's IDE. */
export const DSH_IDE_APP_ID = 'dsh-ide'

/**
 * Parse `{ app, path?, focus?, openSettings? }`.
 * - `app` required (must be dsh-ide)
 * - empty `path` = ensure-running
 * - `focus: true` = intentional bring-to-front (menu); omit/false = ensure only
 * - `openSettings: true` = show the IDE settings tab after launch/focus
 * @returns {{ app: string, path: string, focus: boolean, openSettings: boolean } | null}
 */
export function parseOpenBody(text) {
	let body
	try {
		body = JSON.parse(text)
	} catch {
		return null
	}
	if (typeof body !== 'object' || body === null) return null
	if (typeof body.app !== 'string' || body.app.length === 0) return null
	const path = typeof body.path === 'string' && body.path.trim()
		? body.path.trim()
		: ''
	const focus = body.focus === true
	const openSettings = body.openSettings === true
	// AO-17 P0 (plan 33 §5.4): multi-window launch params. Only present when the
	// caller actually sent them, so the legacy {app, path, focus, openSettings}
	// return shape stays byte-identical for existing callers/probes.
	if (body.newWindow === true || body.background === true) {
		return { app: body.app, path, focus, openSettings, ...(body.newWindow === true ? { newWindow: true } : {}), ...(body.background === true ? { background: true } : {}), ...(body.focus === false ? { focus: false } : {}) }
	}
	return { app: body.app, path, focus, openSettings }
}

/** Absolute existing directory, or a named failure for HTTP mapping. */
export async function assertOpenDirectory(path) {
	if (path === '' || !isAbsolute(path)) {
		return { ok: false, code: 'bad-request', message: 'path must be an absolute directory path' }
	}
	try {
		const info = await stat(path)
		if (!info.isDirectory()) {
			return { ok: false, code: 'not-found', message: `directory does not exist: ${path}` }
		}
	} catch {
		return { ok: false, code: 'not-found', message: `directory does not exist: ${path}` }
	}
	return { ok: true, path }
}
