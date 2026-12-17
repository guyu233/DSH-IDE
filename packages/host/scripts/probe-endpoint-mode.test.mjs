#!/usr/bin/env node
/**
 * Endpoint publish must be owner-readable only (mode 0o600) and ticketless (v2).
 * Writes via endpoint module helpers so product contract is exercised.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'dsh-endpoint-'))
process.env.DSH_HOME = dir

try {
	const {
		writeEndpoint,
		writeCredential,
		readEndpoint,
		readCredential,
		ENDPOINT_FILE,
		CREDENTIAL_FILE,
	} = await import('../src/adapters/dsh-channel/endpoint.ts')

	assert.throws(
		() => writeEndpoint({ version: 2, port: 1, ticket: 'nope' }),
		/must not include ticket/,
	)

	writeEndpoint({
		version: 2,
		port: 4242,
		host: '127.0.0.1',
		peerId: 'peer-1',
		authScheme: 'DshEditor',
		renderPath: '/dsh-ide/render',
		apiBase: '/api',
		assetBase: '/assets',
		wsPath: '/api/remote.mux',
		updatedAt: new Date().toISOString(),
		pid: 1,
	})
	writeCredential({ credential: 'secret-cred', peerId: 'peer-1' })

	const body = readEndpoint()
	assert.equal(body.port, 4242)
	assert.equal(body.ticket, undefined)
	assert.equal(body.version, 2)
	const cred = readCredential()
	assert.equal(cred.credential, 'secret-cred')

	if (process.platform !== 'win32') {
		const mode = statSync(ENDPOINT_FILE).mode & 0o777
		assert.equal(mode, 0o600, `expected 0o600 got ${mode.toString(8)}`)
		const cmode = statSync(CREDENTIAL_FILE).mode & 0o777
		assert.equal(cmode, 0o600, `credential expected 0o600 got ${cmode.toString(8)}`)
	}
	console.log('OK endpoint v2 ticketless + credential file')
} finally {
	rmSync(dir, { recursive: true, force: true })
}
