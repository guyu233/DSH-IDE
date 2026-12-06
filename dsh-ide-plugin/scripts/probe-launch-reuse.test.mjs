#!/usr/bin/env node
/**
 * γ runtime: CLI handoff, stamp gate, no hot-path papers.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const launch = readFileSync(join(root, 'launch/launch.mjs'), 'utf8')
const controller = readFileSync(join(root, 'launch/controller.mjs'), 'utf8')
const fsBorrow = readFileSync(join(root, 'launch/borrow/fs.mjs'), 'utf8')
const scrub = readFileSync(join(root, 'launch/scrub-env.mjs'), 'utf8')
const materialize = readFileSync(join(root, 'launch/borrow/materialize.mjs'), 'utf8')

assert.equal(existsSync(join(root, 'launch/fix-out.mjs')), false)
assert.equal(existsSync(join(root, 'launch/focus-window.mjs')), false)
assert.equal(existsSync(join(root, 'launch/open-path.mjs')), false)
assert.ok(existsSync(join(root, 'launch/install-prepare.mjs')))

assert.match(launch, /resolveLiveIdePid/)
assert.match(launch, /readCodeLockPid/)
assert.match(launch, /ELECTRON_RUN_AS_NODE/)
assert.doesNotMatch(launch, /materializeBorrow|skipMaterialize|ensureElectronRuntime|ensureVSCodeApp/)
assert.doesNotMatch(launch, /launchGui|waitForCodeLockPid|DEFAULT_LAUNCH_WATCH_MS|focusPid\s*:|STDOUT_LOG|cdpPort = 9229/)
assert.match(launch, /code\.lock missing/)
assert.match(launch, /requires a valid ready stamp/)

assert.doesNotMatch(controller, /ideFolders|rememberIdeFolders|startInFlight|setTimeout|1500/)
assert.match(controller, /onPeerReady/)
assert.match(controller, /assertReadyStamp/)
assert.match(controller, /\binstall\b/)
assert.match(controller, /if \(installInFlight\)/)
assert.match(controller, /stamp:\s*ready\.stamp/)

assert.doesNotMatch(scrub, /localScrubbedParentEnv/)
assert.match(scrub, /dsh-subprocess.*scrubbedParentEnv|scrubbedParentEnv missing/)

assert.doesNotMatch(fsBorrow, /copyFileSync\(src, dst\)|cpSync\(target/)
assert.match(fsBorrow, /hardlink failed|junction failed/)

assert.doesNotMatch(materialize, /pathExistsOrAsarVirtual|asar virtual/i)

console.log('OK γ launch reuse: stamp-only CLI + no L2 papers')
