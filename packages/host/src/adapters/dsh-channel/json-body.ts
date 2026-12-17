/**
 * Shared JSON control-body gate for EditorPeer routes.
 *
 * Every `/dsh-ide/*` POST answers the same way for the same mistake: 415 when
 * the media type is not JSON, 413 when the body crosses the route ceiling, and
 * a bounded UTF-8 text for the caller to parse into its own shape. Keeping the
 * gate here means a new route cannot invent a different status for the same
 * failure.
 */
import { readBoundedBody } from './body.ts'
import { sendJson } from './http.ts'

/**
 * Read a JSON-typed request body, or answer and return `undefined`.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ maxBytes?: number }} [options]
 * @returns {Promise<string | undefined>} UTF-8 body text (may be empty), or
 * `undefined` when the gate already wrote the response.
 */
export async function readJsonText(req: any, res: any, options: { maxBytes?: number } = {}) {
	const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
	if (essence !== 'application/json') {
		sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
		return undefined
	}
	const text = await readBoundedBody(req, options.maxBytes)
	if (text === null) {
		sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
		return undefined
	}
	return text
}
