#!/usr/bin/env node
/**
 * Shared JSON control-body gate (`src/adapters/dsh-channel/json-body.ts`).
 *
 * The gate owns the two failures every `/dsh-ide/*` POST shares: wrong media
 * type (415) and over-ceiling body (413). Routes must not invent their own
 * status for the same mistake, so this pins the contract once.
 */
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { readJsonText } from '../src/adapters/dsh-channel/json-body.ts'
import { MAX_CONTROL_JSON_BODY_BYTES } from '../src/adapters/dsh-channel/body.ts'

function res() {
	return {
		status: null,
		headersSent: false,
		writableEnded: false,
		writeHead(status) { this.status = status; this.headersSent = true },
		end() { this.writableEnded = true },
	}
}

function req(body, contentType) {
	const stream = Readable.from(body === undefined ? [] : [Buffer.from(body, 'utf8')])
	stream.headers = contentType === undefined ? {} : { 'content-type': contentType }
	return stream
}

// ---- media type ----------------------------------------------------------
for (const contentType of [undefined, 'text/plain', 'application/json-seq']) {
	const out = res()
	assert.equal(await readJsonText(req('{}', contentType), out), undefined, `refuses ${String(contentType)}`)
	assert.equal(out.status, 415)
	assert.equal(out.writableEnded, true, 'the gate answers instead of leaving the route hanging')
}

// ---- accepted: essence ignores parameters and casing ---------------------
const ok = res()
assert.equal(await readJsonText(req('{"a":1}', 'application/json; charset=utf-8'), ok), '{"a":1}')
assert.equal(ok.status, null, 'an accepted body writes nothing')
const upper = res()
assert.equal(await readJsonText(req('{}', 'Application/JSON'), upper), '{}', 'media type is case-insensitive')

// ---- ceiling -------------------------------------------------------------
const small = res()
assert.equal(
	await readJsonText(req(' '.repeat(16), 'application/json'), small, { maxBytes: 8 }),
	undefined,
	'past the explicit ceiling is refused',
)
assert.equal(small.status, 413)

const control = res()
assert.equal(
	await readJsonText(req('x'.repeat(MAX_CONTROL_JSON_BODY_BYTES + 1), 'application/json'), control, {
		maxBytes: MAX_CONTROL_JSON_BODY_BYTES,
	}),
	undefined,
	'control JSON respects the inbox budget',
)
assert.equal(control.status, 413)

// ---- empty body stays the caller's shape --------------------------------
const empty = res()
assert.equal(await readJsonText(req(undefined, 'application/json'), empty), '', 'empty body is text, not an error')

console.log('OK json-body gate: 415 / 413 / empty, parameter- and case-insensitive media type')
