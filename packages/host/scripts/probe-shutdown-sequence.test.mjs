#!/usr/bin/env node
/**
 * W2 Q21 five-step shutdown ladder: observable order, budgets and one shared
 * 10s ceiling. The ladder is pure here (no timers — the deps are stubs), so the
 * probe also asserts the snapshots the controller exposes via getShutdown().
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createShutdownSequence, SHUTDOWN_TOTAL_MS } from '../src/kernel/lifecycle/shutdown-sequence.ts'

const here = dirname(fileURLToPath(import.meta.url))
const controllerSrc = readFileSync(join(here, '../src/kernel/lifecycle/controller.ts'), 'utf8')

assert.equal(SHUTDOWN_TOTAL_MS, 10_000, 'total ceiling is Q21 10s')

const calls = []
let t = 1_000
const seq = createShutdownSequence({
	now: () => t,
	trace: (line) => calls.push(line),
	drain: (deadlineAt) => { calls.push(`drain@${deadlineAt - 1000}`); t += 1200 },
	flush: () => { calls.push('flush'); t += 100 },
	dispose: () => { calls.push('dispose'); t += 300 },
	kill: () => { calls.push('kill'); t += 10 },
})

const first = seq.run('probe')
const second = seq.run('probe')
assert.equal(await first, await second, 'run() is idempotent: one ladder, same snapshot')
const snap = await first
assert.equal(snap.stages.length, 5, 'a second run() does not restart the ladder')

const stages = snap.stages.map((row) => row.stage)
assert.deepEqual(stages, ['refuse', 'drain', 'flush', 'dispose', 'kill'], '五步 sequence order')
assert.ok(snap.done && !snap.active, 'snapshot marks the ladder done')
for (const row of snap.stages) {
	assert.equal(typeof row.atMs, 'number')
	assert.equal(typeof row.endMs, 'number')
	assert.ok(row.endMs >= row.atMs, `${row.stage} timing is monotonic`)
	assert.equal(typeof row.budgetMs, 'number')
}
assert.ok(snap.totalMs <= SHUTDOWN_TOTAL_MS, 'total stays inside the 10s ceiling')
assert.ok(snap.stages[1].budgetMs >= 2000 && snap.stages[1].budgetMs <= 5000, 'drain budget is 2–5s')
assert.ok(calls.some((line) => /^shutdown stage=refuse at=\d+ms budget=0ms reason=probe$/.test(line)), 'stage trace is observable')
assert.ok(calls.some((line) => line.startsWith('shutdown done reason=probe total=')), 'done trace is observable')
assert.ok(calls.includes('drain@3000'), 'drain gets a deadline = startedAt + drain budget')

// Controller wiring: the ladder snapshot lives behind getShutdown()/teardown().
assert.match(controllerSrc, /createShutdownSequence/)
assert.match(controllerSrc, /getShutdown: \(\) => shutdown\.snapshot\(\)/)
assert.match(controllerSrc, /dispose: async \(deadlineAt\) => \{\s*await lifecycle\.disposeProcesses\(deadlineAt\)/)
assert.match(controllerSrc, /kill: \(\) => \{\s*lifecycle\.killRemaining\('shutdown-kill-step'\)/)
assert.match(controllerSrc, /if \(disposed\) return shutdown\.snapshot\(\)/, 'refuse gate before the ladder')

console.log('OK shutdown sequence: refuse→drain→flush→dispose→kill, 10s ceiling, snapshot observable')
