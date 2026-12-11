/**
 * L3 Peer: bounded HTTP body readers (session / open routes).
 * Not a Launch concern — body ceilings stay with Peer open-path.
 *
 * Door reverse-proxy used to forward bulk Host `/api` through `/dsh-ide/*` and
 * needed a 300 MiB ceiling. Scheme D keeps bulk on Origin → Host `/api`; control
 * JSON (`result` / `notify`) only needs a modest inbox budget.
 */
/** Max launch / startup body size (open-in-app uses 64 KiB). */
const MAX_OPEN_BODY_BYTES = 64 * 1024

/** Max JSON body for EditorPeer control inbox routes (tool result / notify). */
export const MAX_CONTROL_JSON_BODY_BYTES = 4 * 1024 * 1024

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
 * Bounded UTF-8 body text, or null when past the ceiling.
 * @param {import('node:http').IncomingMessage} req
 */
export async function readBoundedBody(req, maxBytes = MAX_OPEN_BODY_BYTES) {
	const body = await readBoundedBodyFromRequest(req, maxBytes)
	return body === null ? null : body.toString('utf8')
}
