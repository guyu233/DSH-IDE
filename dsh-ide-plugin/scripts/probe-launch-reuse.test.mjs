#!/usr/bin/env node
/**
 * Focusing a live IDE must skip heavy materialize and use Cursor-shaped CLI handoff.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const launch = readFileSync(join(root, 'lib/launch.mjs'), 'utf8')

assert.match(launch, /skipMaterialize\s*=\s*false/)
assert.match(launch, /skipMaterialize:\s*decision\s*!==\s*'cold'/)
assert.match(launch, /resolveLiveIdePid/)
assert.match(launch, /readCodeLockPid/)
assert.match(launch, /launchViaCli/)
assert.match(launch, /ELECTRON_RUN_AS_NODE/)
assert.match(launch, /out[/\\]cli\.js|out', 'cli\.js/)
assert.match(launch, /materializeBorrow/)
assert.doesNotMatch(launch, /lib\/runtime\.mjs/)
assert.doesNotMatch(launch, /borrowBinaries/)
assert.match(launch, /earlyExit/)
assert.match(launch, /adopted/)
assert.match(launch, /decision === 'focus'/)
console.log('OK launch reuse: code.lock primary + CLI focus (Cursor-shaped)')
