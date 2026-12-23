#!/usr/bin/env node
/**
 * AO-17 P1 crash-recovery policy probe (pure, offline).
 * Pins backoff schedule, cap, crash-loop ceiling, window reset and the reset helper.
 */
import assert from 'node:assert/strict'
const { dshCrashBackoffMs, dshCrashLoopStep, dshCrashLoopReset, CRASH_LOOP_LIMIT, CRASH_BACKOFF_CAP_MS, CRASH_WINDOW_MS } = await import('../src/kernel/capability/crashRecovery.ts')

assert.deepEqual([1,2,3,4,5,6].map(dshCrashBackoffMs), [1000,2000,4000,8000,16000,30000])
assert.equal(dshCrashBackoffMs(0), 1000); assert.equal(dshCrashBackoffMs(-3), 1000); assert.equal(dshCrashBackoffMs(50), CRASH_BACKOFF_CAP_MS)
let s = dshCrashLoopReset(); assert.deepEqual(s, { crashes: 0, lastCrashAt: 0 })
let now = 1_000_000; const seen = [];
for (let i = 0; i < CRASH_LOOP_LIMIT; i++) { const r = dshCrashLoopStep(s, now); s = r.state; seen.push([r.restart, r.delayMs]); now += 500 }
assert.deepEqual(seen, [[true,1000],[true,2000],[true,4000],[true,8000],[false,0]], 'loop: backoff then stop at limit')
assert.equal(s.crashes, CRASH_LOOP_LIMIT)
// A crash after a long quiet period restarts the counter (fresh incident).
const after = dshCrashLoopStep(s, now + CRASH_WINDOW_MS + 1); assert.equal(after.state.crashes, 1); assert.equal(after.restart, true); assert.equal(after.delayMs, 1000)
// Reset after successful restart clears the loop.
assert.deepEqual(dshCrashLoopReset(), { crashes: 0, lastCrashAt: 0 })
console.log('OK ao17-p1 crash recovery policy: backoff 1s→2s→4s→8s→16s→30s cap; crash loop stops at 5; fresh incident after quiet window resets counter')