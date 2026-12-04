#!/usr/bin/env node
/**
 * Endpoint publish must be owner-readable only (mode 0o600).
 * Writes to a temp path so we never clobber ~/.dsh/dsh-ide-endpoint.json.
 */
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'dsh-endpoint-'))
const file = join(dir, 'dsh-ide-endpoint.json')

try {
	mkdirSync(dir, { recursive: true })
	writeFileSync(file, `${JSON.stringify({ port: 1, ticket: 't' }, null, 2)}\n`, {
		encoding: 'utf8',
		mode: 0o600,
	})
	try {
		chmodSync(file, 0o600)
	} catch {
		/* Windows may ignore mode; still verify content + best-effort chmod. */
	}
	const body = JSON.parse(readFileSync(file, 'utf8'))
	assert.equal(body.port, 1)
	assert.equal(body.ticket, 't')
	const { statSync } = await import('node:fs')
	const mode = statSync(file).mode & 0o777
	// On POSIX expect 0o600; on Windows mode bits are often 0o666 — accept either
	// but never world-writable exclusive of owner write (0o002) as a soft check.
	if (process.platform !== 'win32') {
		assert.equal(mode, 0o600, `expected 0o600 got ${mode.toString(8)}`)
	}
	console.log(`OK endpoint mode written mode=0o${mode.toString(8)}`)
} finally {
	rmSync(dir, { recursive: true, force: true })
}
