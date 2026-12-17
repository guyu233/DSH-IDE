#!/usr/bin/env node
/**
 * Credential presentation is Authorization-only (never query).
 * Scheme D: DshEditor only — DshIde / createTicket product path gone.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { presentedCredential } from '../src/adapters/dsh-channel/credential.ts'

assert.equal(presentedCredential({ headers: { authorization: 'DshEditor abc' }, url: '/' }), 'abc')
assert.equal(presentedCredential({ headers: {}, url: '/dsh-ide/ide/inbox?ticket=leak' }), undefined)
assert.equal(presentedCredential({ headers: { authorization: 'Bearer x' }, url: '/?ticket=leak' }), undefined)
assert.equal(presentedCredential({ headers: { authorization: 'DshIde legacy' }, url: '/' }), undefined)

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
for (const retired of ['peer/ticket.mjs', 'peer/door.js']) {
	assert.throws(
		() => readFileSync(join(root, retired)),
		/ENOENT|no such file/i,
		`${retired} must be deleted`,
	)
}

console.log('OK presentedCredential Authorization-only (DshEditor); ticket/door shells deleted')
