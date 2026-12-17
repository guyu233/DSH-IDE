/**
 * Shared Node HTTP helpers for the EditorPeer control surface.
 */
import { Readable } from 'node:stream'

const HOP_BY_HOP = new Set([
	'transfer-encoding',
	'connection',
	'content-encoding',
	'keep-alive',
])

export function sendJson(res, status, body) {
	if (res.headersSent || res.writableEnded) return
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
	})
	res.end(JSON.stringify(body))
}

function fetchResponseHeaders(response, extra = {}) {
	const out = {}
	for (const [key, value] of response.headers.entries()) {
		if (HOP_BY_HOP.has(key)) continue
		out[key] = value
	}
	Object.assign(out, extra)
	return out
}

/** Write a Fetch Response onto a Node ServerResponse (status + body pipe). */
export function writeFetchResponse(res, response, extraHeaders = {}) {
	res.writeHead(response.status, fetchResponseHeaders(response, extraHeaders))
	if (!response.body) {
		res.end()
		return
	}
	Readable.fromWeb(response.body).pipe(res)
}
