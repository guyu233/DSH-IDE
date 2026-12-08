#!/usr/bin/env node
/**
 * γ install-prepare + ready-stamp contract; hot path must not materialize.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const install = readFileSync(join(root, 'launch/install-prepare.mjs'), 'utf8')
const launch = readFileSync(join(root, 'launch/launch.mjs'), 'utf8')
const controller = readFileSync(join(root, 'launch/controller.mjs'), 'utf8')
const index = readFileSync(join(root, 'index.js'), 'utf8')
const paths = readFileSync(join(root, 'launch/borrow/paths.mjs'), 'utf8')

assert.ok(existsSync(join(root, 'launch/install-prepare.mjs')))
assert.match(paths, /readyStampPath/)
assert.match(install, /READY_STAMP_VERSION\s*=\s*1/)
assert.match(install, /export function installPrepare/)
assert.match(install, /export function repairPrepare/)
assert.match(install, /export function assertReadyStamp/)
assert.match(install, /materializeBorrow\(/)
assert.match(install, /ensureHostPeers/)
assert.doesNotMatch(install, /skipMaterialize/)
assert.match(install, /ready-stamp\.json|readyStampPath/)

assert.match(controller, /assertReadyStamp/)
assert.match(controller, /installPrepare|install\(/)
assert.match(controller, /repairPrepare|repair\(/)
assert.match(controller, /installInFlight/)
assert.doesNotMatch(controller, /materializeBorrow\(/)

assert.match(index, /install-prepare|launch\.install/)
assert.doesNotMatch(launch, /materializeBorrow/)
assert.doesNotMatch(launch, /skipMaterialize/)
assert.doesNotMatch(launch, /async function launchGui|launchGui\(/)
assert.match(launch, /stamp\.runtimeDir|stamp\.cliJs/)
assert.match(launch, /ELECTRON_RUN_AS_NODE/)

console.log('OK γ install-prepare + stamp gate; runtime stamp-only (no materialize on hot path)')
