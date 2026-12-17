#!/usr/bin/env node
/**
 * Product path must not keep Door reverse-proxy / DshIde ticket shells.
 */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const peerRoot = join(dirname(fileURLToPath(import.meta.url)), '../src/adapters/dsh-channel')
assert.equal(existsSync(join(peerRoot, 'door.js')), false, 'door.js must be deleted')
assert.equal(existsSync(join(peerRoot, 'ticket.mjs')), false, 'ticket.mjs must be deleted')

const files = readdirSync(peerRoot).filter((n) => /\.(ts|mjs|js)$/.test(n))
for (const name of files) {
	const text = readFileSync(join(peerRoot, name), 'utf8')
	assert.doesNotMatch(text, /createTicket\s*\(/, `${name}: createTicket`)
	assert.doesNotMatch(text, /Authorization:\s*DshIde/, `${name}: DshIde`)
	// Forbid creating an owner Peer; editor→owner elevation for shared `/api`
	// fetch (exact-route gate) is the intentional trusted-local admission.
	assert.doesNotMatch(text, /createPeer\s*\(\s*\{[^}]*kind:\s*['"]owner['"]/, `${name}: borrow owner peer`)
	assert.doesNotMatch(text, /function forwardHost|DOOR_PATHS\.web/, `${name}: web loopback`)
}

console.log(`OK no Door/ticket shells in peer/ (${files.length} files)`)
