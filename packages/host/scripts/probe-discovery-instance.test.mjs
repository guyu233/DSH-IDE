#!/usr/bin/env node
/**
 * Discovery generation ownership: an old plugin instance unloading after HMR
 * must not delete the endpoint/credential a newer instance just published on
 * the same webServer port.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'dsh-discovery-'))
process.env.DSH_HOME = dir

try {
	const {
		clearCredential,
		clearEndpoint,
		ENDPOINT_FILE,
		CREDENTIAL_FILE,
		readCredential,
		readEndpoint,
		writeCredential,
		writeEndpoint,
	} = await import('../src/adapters/dsh-channel/endpoint.ts')

	writeEndpoint({ port: 4242, peerId: 'peer-1', instanceId: 'new', host: '127.0.0.1' })
	writeCredential({ credential: 'new-secret', peerId: 'peer-1', instanceId: 'new' })

	clearEndpoint(4242, 'old')
	clearCredential('old')
	assert.equal(readEndpoint()?.instanceId, 'new', 'old instance must not clear the new endpoint')
	assert.equal(readCredential()?.credential, 'new-secret', 'old instance must not clear the new credential')

	clearEndpoint(4242, 'new')
	clearCredential('new')
	assert.equal(readEndpoint(), null)
	assert.equal(readCredential(), null)

	// Legacy callers without a generation keep the old port-only behavior.
	writeEndpoint({ port: 4242, peerId: 'peer-1', instanceId: 'legacy' })
	clearEndpoint(4242)
	assert.equal(readEndpoint(), null)
	rmSync(ENDPOINT_FILE, { force: true })
	rmSync(CREDENTIAL_FILE, { force: true })
	console.log('OK discovery generation ownership (HMR does not delete newer files)')
} finally {
	rmSync(dir, { recursive: true, force: true })
}
