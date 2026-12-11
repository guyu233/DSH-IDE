#!/usr/bin/env node
/**
 * Apply-time import cost, measured in plain Node.
 *
 * `index.js` is imported by the Host before `apply()`; a cold import must
 * resolve the schemastery peer without Electron's asar patch. This probe pins
 * both facts: the import completes, and it stays under a generous ceiling so a
 * future eager dependency cannot silently return to the apply path.
 */
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'

const started = performance.now()
const mod = await import('../index.js')
const ms = performance.now() - started

assert.equal(typeof mod.apply, 'function', 'index.js must export apply')
assert.equal(typeof mod.name, 'string', 'index.js must export name')
// schemastery's `z.object(...)` factory is callable, so the real re-export is
// a function; the task snippet's `typeof === 'object'` expectation is wrong.
assert.equal(typeof mod.Config, 'function', 'index.js must re-export Config')
assert.ok(ms < 2000, `cold import must stay under 2000 ms, got ${ms.toFixed(1)} ms`)

console.log(`OK import timing: index.js cold import ${ms.toFixed(1)} ms (ceiling 2000 ms)`)
