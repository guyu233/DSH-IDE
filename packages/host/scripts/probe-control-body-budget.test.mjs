#!/usr/bin/env node
/**
 * Control-plane JSON bodies must not keep the Door reverse-proxy 300 MiB budget.
 *
 * After Scheme D, `/dsh-ide/ide/result` and `/dsh-ide/ide/notify` only carry
 * inbox JSON (tool outcomes / dirty notifies). Launch / startup stay at the
 * open-in-app 64 KiB ceiling. Data-plane bulk stays on Host `/api` via Origin.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readBoundedBodyFromRequest } from '../src/adapters/dsh-channel/body.ts'
import { Readable } from 'node:stream'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const bodySrc = readFileSync(join(root, 'src/adapters/dsh-channel/body.ts'), 'utf8')
const sessionSrc = readFileSync(join(root, 'src/adapters/dsh-channel/session.ts'), 'utf8')

assert.doesNotMatch(bodySrc, /MAX_FORWARDED_BODY_BYTES/, 'Door forward budget name must be gone')
assert.doesNotMatch(bodySrc, /300\s*\*\s*1024\s*\*\s*1024/, '300 MiB Door ceiling must be gone')
assert.match(bodySrc, /MAX_CONTROL_JSON_BODY_BYTES/, 'control JSON budget must be named')
assert.match(bodySrc, /4\s*\*\s*1024\s*\*\s*1024/, 'control JSON budget is 4 MiB')
assert.match(bodySrc, /64\s*\*\s*1024/, 'open/launch budget stays 64 KiB')

assert.match(sessionSrc, /MAX_CONTROL_JSON_BODY_BYTES/)
assert.doesNotMatch(sessionSrc, /MAX_FORWARDED_BODY_BYTES/)
assert.equal(
	(sessionSrc.match(/readJsonText\(req,\s*res,\s*\{\s*maxBytes:\s*MAX_CONTROL_JSON_BODY_BYTES\s*\}\)/g) ?? []).length,
	3,
	'result + notify + process must share the control JSON budget (and its media-type gate)',
)

const { MAX_CONTROL_JSON_BODY_BYTES } = await import('../src/adapters/dsh-channel/body.ts')
assert.equal(MAX_CONTROL_JSON_BODY_BYTES, 4 * 1024 * 1024)

async function asRequest(bytes) {
	const stream = Readable.from([Buffer.alloc(bytes, 0x61)])
	return stream
}

{
	const ok = await readBoundedBodyFromRequest(await asRequest(1024), MAX_CONTROL_JSON_BODY_BYTES)
	assert.ok(Buffer.isBuffer(ok) && ok.length === 1024)
}
{
	const over = await readBoundedBodyFromRequest(
		await asRequest(MAX_CONTROL_JSON_BODY_BYTES + 1),
		MAX_CONTROL_JSON_BODY_BYTES,
	)
	assert.equal(over, null, 'one byte past the control budget must reject')
}

console.log('OK control body budget: 4 MiB JSON / 64 KiB open; Door 300 MiB gone')
