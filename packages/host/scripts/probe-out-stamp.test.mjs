#!/usr/bin/env node
/**
 * L2 γ: no fixOut; runtime never materializes; install owns borrow.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const launch = readFileSync(join(root, 'src/adapters/runtime/launch.ts'), 'utf8')
const install = readFileSync(join(root, 'src/adapters/runtime/install-prepare.ts'), 'utf8')

assert.equal(existsSync(join(root, 'launch/fix-out.mjs')), false, 'launch/fix-out.mjs must be deleted')
assert.equal(existsSync(join(root, 'launch/focus-window.mjs')), false, 'launch/focus-window.mjs must be deleted')
assert.doesNotMatch(launch, /from\s+['"]\.\/fix-out\.mjs['"]/)
assert.doesNotMatch(launch, /from\s+['"]\.\/focus-window\.mjs['"]/)
assert.doesNotMatch(launch, /fixOutInChild|outFixes|dsh-ide-out-stamp|focusProcessWindows/)
assert.doesNotMatch(launch, /materializeBorrow|skipMaterialize|ensureElectronRuntime/)
assert.match(install, /materializeBorrow/)
assert.doesNotMatch(install, /skipMaterialize/)
assert.doesNotMatch(launch, /lib\/runtime\.mjs/)
console.log('OK L2 γ: no fixOut; runtime stamp-only; install owns materialize')
