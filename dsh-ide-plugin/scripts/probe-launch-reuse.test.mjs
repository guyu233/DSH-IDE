#!/usr/bin/env node
/**
 * Focusing a live IDE must skip fixOut (prepare({ skipOutFix: true })).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const launch = readFileSync(join(root, 'lib/launch.mjs'), 'utf8')

assert.match(launch, /skipOutFix\s*=\s*false/)
assert.match(launch, /skipOutFix:\s*reuse/)
assert.match(launch, /const reuse = !!\(existingIdePid && isProcessAlive\(existingIdePid\)\)/)
assert.match(launch, /const borrowed = skipOutFix \? \[\] : borrowBinaries/)
assert.doesNotMatch(
	launch,
	/const prepared = prepare\(\{ root, version, appDir \}\)/,
	'cold prepare without skipOutFix flag must not be the only path',
)
console.log('OK launch reuse skips borrow + fixOut')
