#!/usr/bin/env node
/**
 * Apply-time import cost, measured in plain Node.
 *
 * `index.js` is imported by the Host before `apply()`; a cold import must
 * resolve the schemastery peer without Electron's asar patch. This probe pins
 * both facts: the import completes, and it stays under a generous ceiling so a
 * future eager dependency cannot silently return to the apply path.
 *
 * The probe runner gives every offline probe an isolated DSH_HOME. Build a
 * minimal profile fixture there so `src/shared/host-package.ts` can resolve
 * schemastery exactly as it does on an installed profile; the probe must not
 * depend on DSH_PROBE_REAL_HOME.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

const fixtureRoot = mkdtempSync(join(tmpdir(), 'dsh-ide-import-timing-'))
const packageDir = join(fixtureRoot, 'profiles', 'desktop', 'node_modules', '@deepseek-ai', 'schemastery')
mkdirSync(packageDir, { recursive: true })
writeFileSync(join(packageDir, 'package.json'), `${JSON.stringify({
	name: '@deepseek-ai/schemastery',
	version: '0.0.0-probe-fixture',
	type: 'module',
	main: 'index.js',
	exports: './index.js',
}, null, 2)}\n`)
writeFileSync(join(packageDir, 'index.js'), [
	'const chain = { min() { return this }, max() { return this }, description() { return this } }',
	'const string = () => chain',
	'const number = () => chain',
	'const boolean = () => chain',
	'const object = (shape) => Object.assign(function Config() {}, {',
	'  shape,',
	'  parse: (value) => value,',
	'  description() { return this },',
	'})',
	'const z = { object, string, number, boolean }',
	'export default z',
	'export { z, string }',
].join('\n'))

delete process.env.DSH_PROBE_REAL_HOME
process.env.DSH_PROFILE_DIR = join(fixtureRoot, 'profiles', 'desktop')

const started = performance.now()
let mod
try {
	mod = await import('../src/index.ts')
} finally {
	rmSync(fixtureRoot, { recursive: true, force: true })
}
const ms = performance.now() - started

assert.equal(typeof mod.apply, 'function', 'index.js must export apply')
assert.equal(typeof mod.name, 'string', 'index.js must export name')
// schemastery's `z.object(...)` factory is callable, so the real re-export is
// a function; the task snippet's `typeof === 'object'` expectation is wrong.
assert.equal(typeof mod.Config, 'function', 'index.js must re-export Config')
assert.ok(ms < 2000, `cold import must stay under 2000 ms, got ${ms.toFixed(1)} ms`)

console.log(`OK import timing: index.js cold import ${ms.toFixed(1)} ms (ceiling 2000 ms)`)
