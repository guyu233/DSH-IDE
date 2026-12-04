/**
 * Open-in-app shaped wire helpers for the Editor button.
 *
 * Official `@deepseek-ai/dsh-host-open-in-app` posts `{ app, path }` to
 * `/open-in-app/open` after `selectSessionDirectory`. We cannot inject into
 * that compile-time catalog from a plugin, so the Editor row speaks the same
 * payload shape on `/dsh-ide/launch` and opens **this** plugin's IDE.
 */

import { isAbsolute } from 'node:path'
import { stat } from 'node:fs/promises'

/** Catalog id for this plugin's IDE (mirrors open-in-app app ids). */
export const DSH_IDE_APP_ID = 'dsh-ide'

/** Max launch body size (open-in-app uses 64 KiB). */
export const MAX_OPEN_BODY_BYTES = 64 * 1024

/** Match the Host /api bridge's resident-body ceiling for forwarded RPCs. */
export const MAX_FORWARDED_BODY_BYTES = 300 * 1024 * 1024

/** Read one bounded UTF-8 node request body; null means too large. */
export async function readBoundedBodyFromRequest(req, maxBytes = MAX_OPEN_BODY_BYTES) {
	const chunks = []
	let size = 0
	for await (const chunk of req) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
		size += buf.byteLength
		if (size > maxBytes) {
			req.resume()
			return null
		}
		chunks.push(buf)
	}
	return Buffer.concat(chunks, size)
}

/**
 * Parse an open-in-app-shaped body. Accepts legacy `{ workspace }` as `path`.
 * Empty `path` means focus-only (reuse / bring IDE forward without opening a folder).
 * @returns {{ app: string, path: string } | null}
 */
export function parseOpenBody(text) {
	let body
	try {
		body = JSON.parse(text)
	} catch {
		return null
	}
	if (typeof body !== 'object' || body === null) return null
	const app = typeof body.app === 'string' && body.app.length > 0
		? body.app
		: DSH_IDE_APP_ID
	const path = typeof body.path === 'string' && body.path.trim()
		? body.path.trim()
		: typeof body.workspace === 'string' && body.workspace.trim()
			? body.workspace.trim()
			: ''
	return { app, path }
}

/** Absolute existing directory, or a named failure for the door to map to HTTP. */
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

/**
 * Same bounded body read as open-in-app's host route: UTF-8 text, or null when
 * past the ceiling (remainder drained so the socket stays usable).
 * @param {import('node:http').IncomingMessage} req
 */
export async function readBoundedBody(req, maxBytes = MAX_OPEN_BODY_BYTES) {
	const body = await readBoundedBodyFromRequest(req, maxBytes)
	return body === null ? null : body.toString('utf8')
}
