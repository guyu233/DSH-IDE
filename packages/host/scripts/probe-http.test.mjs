#!/usr/bin/env node
/**
 * L3 http helpers: JSON control responses and Fetch→Node body piping.
 *
 * These helpers sit on every EditorPeer control route, so a regression here
 * breaks tool results, discovery and settings writes at once. The probe pins
 * the wire contract (status, headers, body) without a live Host.
 */
import assert from 'node:assert/strict'
import { sendJson, writeFetchResponse } from '../src/adapters/dsh-channel/http.ts'

function fakeResponse() {
	const calls = { head: [], chunks: [], ended: false }
	return {
		calls,
		headersSent: false,
		writableEnded: false,
		writeHead(status, headers) {
			calls.head.push({ status, headers })
			this.headersSent = true
		},
		end(chunk) {
			if (chunk !== undefined) calls.chunks.push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk)
			calls.ended = true
			this.writableEnded = true
		},
		on() { },
		once() { },
		emit() { },
		write(chunk) { calls.chunks.push(chunk) },
	}
}

// ---- sendJson: shape, headers, and the already-sent guard -----------------
const json = fakeResponse()
sendJson(json, 201, { ok: true, target: 'ide' })
assert.equal(json.calls.head.length, 1)
assert.equal(json.calls.head[0].status, 201)
assert.equal(json.calls.head[0].headers['content-type'], 'application/json; charset=utf-8')
assert.equal(json.calls.head[0].headers['cache-control'], 'no-store', 'control JSON stays uncached')
assert.equal(json.calls.chunks[0], JSON.stringify({ ok: true, target: 'ide' }))

const closed = fakeResponse()
closed.headersSent = true
sendJson(closed, 500, { ok: false })
assert.equal(closed.calls.head.length, 0, 'never double-write headers')
assert.equal(closed.calls.ended, false)

const ended = fakeResponse()
ended.writableEnded = true
sendJson(ended, 200, { ok: true })
assert.equal(ended.calls.head.length, 0, 'never write after the response ended')

// ---- writeFetchResponse: hop-by-hop headers dropped, body piped -----------
const headers = new Headers({
	'content-type': 'text/html',
	'transfer-encoding': 'chunked',
	connection: 'keep-alive',
	'content-encoding': 'gzip',
})
const fetchRes = new Response('hello', { status: 206, headers })
const piped = fakeResponse()
writeFetchResponse(piped, fetchRes, { 'x-dsh-extra': '1' })
assert.equal(piped.calls.head[0].status, 206)
const sent = piped.calls.head[0].headers
assert.equal(sent['content-type'], 'text/html')
assert.equal(sent['x-dsh-extra'], '1', 'caller headers win the merge')
for (const hop of ['transfer-encoding', 'connection', 'content-encoding']) {
	assert.equal(sent[hop], undefined, `hop-by-hop ${hop} must not be forwarded`)
}

// ---- null body: head ends cleanly ----------------------------------------
const empty = new Response(null, { status: 204 })
const emptyRes = fakeResponse()
writeFetchResponse(emptyRes, empty)
assert.equal(emptyRes.calls.head[0].status, 204)
assert.equal(emptyRes.calls.ended, true)

console.log('OK L3 http: JSON control shape + hop-by-hop stripping + empty body end')
