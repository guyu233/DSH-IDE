#!/usr/bin/env node
/**
 * γ install-prepare + ready-stamp contract; hot path must not materialize.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const install = readFileSync(join(root, 'src/adapters/runtime/install-prepare.ts'), 'utf8')
const launch = readFileSync(join(root, 'src/adapters/runtime/launch.ts'), 'utf8')
const controller = readFileSync(join(root, 'src/kernel/lifecycle/controller.ts'), 'utf8')
const index = readFileSync(join(root, 'src/index.ts'), 'utf8')
const paths = readFileSync(join(root, 'src/adapters/runtime/borrow/paths.ts'), 'utf8')

assert.ok(existsSync(join(root, 'src/adapters/runtime/install-prepare.ts')))
assert.match(paths, /readyStampPath/)
// The stamp version constant lives with the runtime stamp gate now.
assert.match(install, /READY_STAMP_VERSION/)
// installPrepare is install-only and now async: the controller
// loads them dynamically so plugin apply does not parse borrow machinery.
assert.match(install, /export async function installPrepare/)
assert.doesNotMatch(install, /export function assertReadyStamp/, 'the stamp gate lives only in the runtime leaf')
assert.match(install, /materializeBorrow\(/)
assert.match(install, /await import\('\.\/borrow\/materialize\.ts'\)/, 'materialize must load on demand')
assert.match(install, /ensureHostPeers/)
assert.doesNotMatch(install, /skipMaterialize/)
assert.match(install, /ready-stamp\.json|readyStampPath/)
assert.ok(existsSync(join(root, 'src/adapters/runtime/ready-stamp.ts')), 'runtime stamp gate must live in its own leaf')
const stamp = readFileSync(join(root, 'src/adapters/runtime/ready-stamp.ts'), 'utf8')
assert.match(stamp, /READY_STAMP_VERSION\s*=\s*1/)
assert.match(stamp, /export function assertReadyStamp/)
assert.doesNotMatch(stamp, /materializeBorrow|borrow\/index\.mjs/, 'stamp gate must not pull install machinery')

assert.match(controller, /assertReadyStamp/)
assert.match(controller, /installPrepare|install\(/)
assert.doesNotMatch(controller, /repairPrepare|repair\(/, 'repair is not a product path; re-apply owns re-install')
assert.match(controller, /runtime\.install\.installPrepare/, 'controller must load install on demand')
assert.match(controller, /runtime\.install\.assertReadyStamp/, 'controller must use the runtime stamp leaf')
assert.match(controller, /installInFlight/)
assert.doesNotMatch(controller, /materializeBorrow\(/)

assert.match(index, /install-prepare|launch\.install/)
assert.doesNotMatch(launch, /materializeBorrow/)
assert.doesNotMatch(launch, /skipMaterialize/)
assert.doesNotMatch(launch, /async function launchGui|launchGui\(/)
assert.match(launch, /stamp\.runtimeDir|stamp\.cliJs/)
assert.match(launch, /ELECTRON_RUN_AS_NODE/)

console.log('OK γ install-prepare + stamp gate; runtime stamp-only (no materialize on hot path)')
