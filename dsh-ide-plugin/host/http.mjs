/**
 * Shared Node HTTP helpers for the door (JSON replies + Fetch/Web body pipe).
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

/** Copy Fetch response headers, dropping hop-by-hop; optional overrides. */
export function fetchResponseHeaders(response, extra = {}) {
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

/** Strip request headers that must not be forwarded to Host. */
export function copyInboundHeaders(req, { drop = [] } = {}) {
	const banned = new Set(['host', 'connection', 'content-length', ...drop])
	const headers = {}
	for (const [key, value] of Object.entries(req.headers ?? {})) {
		if (banned.has(key) || value === undefined) continue
		if (key.startsWith('sec-fetch-') || key === 'transfer-encoding') continue
		headers[key] = Array.isArray(value) ? value.join(',') : value
	}
	return headers
}
