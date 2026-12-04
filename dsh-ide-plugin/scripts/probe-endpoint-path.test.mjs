#!/usr/bin/env node
/**
 * Endpoint path helpers: single module owns the on-disk file contract.
 */
import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ENDPOINT_FILE, clearEndpoint, readEndpoint } from '../lib/endpoint.mjs'

const expectedHome = (typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim())
	? process.env.DSH_HOME.trim()
	: join(homedir(), '.dsh')
assert.equal(ENDPOINT_FILE, join(expectedHome, 'dsh-ide-endpoint.json'))

const live = readEndpoint()
assert.ok(live === null || typeof live === 'object')
clearEndpoint(Number.MAX_SAFE_INTEGER)
console.log('OK endpoint path module + safe clear')
