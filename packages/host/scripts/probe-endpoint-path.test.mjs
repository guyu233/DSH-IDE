#!/usr/bin/env node
/**
 * Endpoint path helpers: single module owns the on-disk file contract.
 *
 * Runs against an isolated $DSH_HOME: the suite must never touch the live
 * Host's endpoint/credential files.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'dsh-endpoint-path-'))
process.env.DSH_HOME = dir

try {
	const {
		CREDENTIAL_FILE,
		ENDPOINT_FILE,
		clearCredential,
		clearEndpoint,
		readEndpoint,
	} = await import('../src/adapters/dsh-channel/endpoint.ts')

	assert.equal(ENDPOINT_FILE, join(dir, 'dsh-ide-endpoint.json'))
	assert.equal(CREDENTIAL_FILE, join(dir, 'dsh-ide-editor-credential.json'))

	const live = readEndpoint()
	assert.ok(live === null || typeof live === 'object')
	clearEndpoint(Number.MAX_SAFE_INTEGER)
	clearCredential()
	console.log('OK endpoint + credential path module + safe clear')
} finally {
	rmSync(dir, { recursive: true, force: true })
}
