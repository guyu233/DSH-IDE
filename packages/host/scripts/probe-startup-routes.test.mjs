#!/usr/bin/env node
/**
 * `/dsh-ide/startup` route contract (L3).
 *
 * The settings panel's only write path. This pins authorization, method and
 * content-type gates, body validation, the fail-closed write error, and the
 * "one decision point" delegation to Launch's getStartup/setStartup —
 * without a live Host.
 */
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { createStartupRouteHandlers } from '../src/adapters/dsh-channel/startup-routes.ts'

/** Resolve when the handler answers; every case must answer exactly once. */
function capture() {
	let settle
	const done = new Promise((resolve) => { settle = resolve })
	const res = {
		status: null,
		headers: null,
		body: null,
		headersSent: false,
		writableEnded: false,
		writeHead(status, headers) {
			this.status = status
			this.headers = headers
			this.headersSent = true
		},
		end(text) {
			this.body = text === undefined ? '' : JSON.parse(text)
			this.writableEnded = true
			settle()
		},
	}
	return { res, done }
}

function req(method, body, contentType = 'application/json') {
	const headers = {}
	if (contentType !== null) headers['content-type'] = contentType
	const stream = body === undefined
		? Readable.from([])
		: Readable.from([Buffer.from(body, 'utf8')])
	stream.method = method
	stream.headers = headers
	return stream
}

const calls = []
let startup = { target: 'desktop', defaultTarget: 'desktop', lastSurface: 'ide', launchIde: false, source: 'policy' }
const handlers = createStartupRouteHandlers({
	admitsLaunch: (incoming, peer) => peer?.allowed === true,
	getStartup: () => startup,
	setStartup: (value) => {
		calls.push(value)
		if (value === 'everything') return { ok: false, code: 'bad-request', error: 'unknown startup target' }
		if (value === 'boom') return { ok: false, code: 'write-failed', error: 'disk full' }
		startup = { ...startup, target: value }
		return { ok: true, ...startup }
	},
})

async function call(method, body, { contentType = 'application/json', allowed = true } = {}) {
	const { res, done } = capture()
	handlers.handleStartup(req(method, body, contentType), res, { allowed })
	await done
	return res
}

// ---- authorization first, before any parsing ------------------------------
let res = await call('GET', undefined, { allowed: false })
assert.equal(res.status, 403)
assert.equal(res.body.code, 'forbidden')
assert.equal(calls.length, 0, 'a refused caller never reaches the policy writer')

// ---- method gate ----------------------------------------------------------
res = await call('PUT', '{}')
assert.equal(res.status, 405)
assert.equal(res.body.ok, false)

// ---- read -----------------------------------------------------------------
res = await call('GET')
assert.equal(res.status, 200)
assert.deepEqual(res.body, { ok: true, ...startup }, 'GET returns the Launch-owned policy verbatim')

// ---- content type ---------------------------------------------------------
res = await call('POST', '{"target":"ide"}', { contentType: 'text/plain' })
assert.equal(res.status, 415)
res = await call('POST', '{"target":"ide"}', { contentType: 'application/json; charset=utf-8' })
assert.equal(res.status, 200, 'content-type essence ignores parameters')

// ---- body validation ------------------------------------------------------
res = await call('POST', '{not json')
assert.equal(res.status, 400)
res = await call('POST', '{"target":42}')
assert.equal(res.status, 400)
res = await call('POST', '{}')
assert.equal(res.status, 400)
res = await call('POST', JSON.stringify({ target: 'x'.repeat(64) }))
assert.equal(res.status, 400, 'over-long target strings are refused before the writer')

// ---- writer outcomes ------------------------------------------------------
res = await call('POST', '{"target":"everything"}')
assert.equal(res.status, 400)
assert.equal(res.body.code, 'bad-request')

res = await call('POST', '{"target":"boom"}')
assert.equal(res.status, 500, 'a failed write is never reported as success')
assert.equal(res.body.code, 'write-failed')
assert.match(res.body.message, /disk full/)

const before = startup.target
res = await call('POST', '{"target":"last"}')
assert.equal(res.status, 200)
assert.equal(res.body.ok, true)
assert.equal(res.body.target, 'last')
assert.notEqual(before, startup.target, 'the accepted target reaches the policy')

// ---- oversized body -------------------------------------------------------
const { res: bigRes, done: bigDone } = capture()
const bigReq = Readable.from([Buffer.alloc(70 * 1024, 0x20)])
bigReq.method = 'POST'
bigReq.headers = { 'content-type': 'application/json' }
handlers.handleStartup(bigReq, bigRes, { allowed: true })
await bigDone
assert.equal(bigRes.status, 413)
assert.equal(bigRes.body.code, 'payload-too-large')

console.log('OK startup route: auth → method → media type → body → writer, fail-closed')
