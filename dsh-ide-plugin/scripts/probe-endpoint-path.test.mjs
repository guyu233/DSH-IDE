#!/usr/bin/env node
/**
 * Endpoint path helpers: single module owns the on-disk file contract.
 */
import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { CREDENTIAL_FILE, ENDPOINT_FILE, clearCredential, clearEndpoint, readEndpoint } from '../peer/endpoint.mjs'

const expectedHome = (typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim())
	? process.env.DSH_HOME.trim()
	: join(homedir(), '.dsh')
assert.equal(ENDPOINT_FILE, join(expectedHome, 'dsh-ide-endpoint.json'))
assert.equal(CREDENTIAL_FILE, join(expectedHome, 'dsh-ide-editor-credential.json'))

const live = readEndpoint()
assert.ok(live === null || typeof live === 'object')
clearEndpoint(Number.MAX_SAFE_INTEGER)
clearCredential()
console.log('OK endpoint + credential path module + safe clear')
