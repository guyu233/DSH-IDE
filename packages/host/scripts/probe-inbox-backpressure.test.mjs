#!/usr/bin/env node
/**
 * W4-FIX-INBOX T3: inbox backpressure, dispose cleanup, timeout gate.
 */
import assert from 'node:assert/strict'
import { createInbox } from '../src/kernel/capability/inbox.ts'

const unhandled = []
const onUnhandled = (reason) => unhandled.push(reason)
process.on('unhandledRejection', onUnhandled)

// 1. 300 concurrent asks: hard cap, explicit backpressure rejections, no leaks.
// Stage-6: the grace only needs to be long enough for the synchronous peak
// assertion; 60 s was a pure wall-clock wait for the 256 accepted asks.
const inbox = createInbox({ askTimeoutMs: 60_000, noTakerGraceMs: 200 })
const settled = []
for (let i = 0; i < 300; i += 1) {
  settled.push(inbox.ask('ide.diagnostics', { i }, { timeoutMs: 60_000 }).then(
    () => ({ ok: true, message: '' }),
    (error) => ({ ok: false, message: error instanceof Error ? error.message : String(error) }),
  ))
}
const peak = inbox.snapshot()
assert.ok(peak.pending <= 256, `pending must be <= 256, got ${peak.pending}`)
assert.ok(peak.waiters <= 256, `waiters must be <= 256, got ${peak.waiters}`)
const outcomes = await Promise.all(settled)
const full = outcomes.filter((r) => !r.ok && r.message.includes('inbox queue is full'))
assert.ok(full.length >= 44, `expected >=44 queue-full rejections, got ${full.length}`)
assert.equal(unhandled.length, 0, 'no unhandledRejection during backpressure')
inbox.dispose()
await new Promise((resolve) => setTimeout(resolve, 5))
const afterDispose = inbox.snapshot()
assert.equal(afterDispose.pending, 0)
assert.equal(afterDispose.waiters, 0)
assert.equal(afterDispose.pollers, 0)
assert.equal(afterDispose.disposed, true)
assert.equal(afterDispose.live, false)
assert.equal(unhandled.length, 0, 'dispose must not leak unhandled rejections')

// 2. WI-026: non-finite / non-positive timeoutMs must use injected askTimeoutMs,
// not Node's silent 1 ms clamp. grace is large so only the ask timer can fire.
const timeoutInbox = createInbox({ askTimeoutMs: 120, noTakerGraceMs: 5_000 })
for (const raw of [NaN, Infinity, -Infinity, -1, 0]) {
  const started = performance.now()
  await assert.rejects(timeoutInbox.ask('ide.context', {}, { timeoutMs: raw }), /within 120ms/)
  const elapsed = performance.now() - started
  assert.ok(elapsed > 100, `timeoutMs=${raw} must not clamp to 1 ms, got ${elapsed.toFixed(2)} ms`)
}
timeoutInbox.dispose()

// Custom maxPending override.
const small = createInbox({ maxPending: 2, noTakerGraceMs: 5_000, askTimeoutMs: 5_000 })
const smallOutcomes = await Promise.all(Array.from({ length: 3 }, () => small.ask('ide.context', {}).then(
  () => ({ ok: true }),
  (error) => ({ ok: false, message: String(error?.message ?? error) }),
)))
assert.equal(smallOutcomes.filter((r) => !r.ok && r.message.includes('inbox queue is full')).length, 1)
small.dispose()

process.off('unhandledRejection', onUnhandled)
assert.equal(unhandled.length, 0, 'no unhandledRejection overall')
console.log('OK inbox backpressure: 300 asks -> 256 pending / >=44 queue-full; dispose reset; timeout gate')
