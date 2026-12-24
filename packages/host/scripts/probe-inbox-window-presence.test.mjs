#!/usr/bin/env node
/**
 * AO-17 P0 — per-window presence in the inbox kernel (plan 33 §5.3).
 * take(timeoutMs, {workerId}) records presence for that workerId; the aggregate
 * boolean presence (subscribePresence) is unchanged; snapshot()/presenceSnapshot()
 * expose per-window liveness and headlessReady:false until P1.
 */
import assert from 'node:assert/strict'
import { createInbox } from '../src/kernel/capability/inbox.ts'

{
  const inbox = createInbox()
  assert.deepEqual(inbox.presenceSnapshot(), { live: false, windows: [], headlessReady: false }, 'fresh inbox: nobody present')
  assert.deepEqual(inbox.snapshot().windows, [], 'snapshot carries the per-window list')
  assert.equal(inbox.snapshot().headlessReady, false, 'headlessReady false until P1')

  const seen = []
  const off = inbox.subscribeWindowPresence((s) => seen.push(s))
  assert.equal(seen.length, 1, 'subscription gets an immediate snapshot')
  assert.equal(seen[0].live, false)

  // worker A takes (idle poll) → only A is live
  const a = inbox.take(500, { workerId: 'win:1' })
  await new Promise((r) => setTimeout(r, 20))
  let snap = inbox.presenceSnapshot()
  assert.equal(snap.live, true, 'aggregate presence is true')
  assert.deepEqual(snap.windows, [{ workerId: 'win:1', live: true }], 'only win:1 is live')
  // worker B takes concurrently
  const b = inbox.take(500, { workerId: 'win:2' })
  await new Promise((r) => setTimeout(r, 20))
  snap = inbox.presenceSnapshot()
  assert.deepEqual(snap.windows.map((w) => w.workerId).sort(), ['win:1', 'win:2'], 'both windows tracked separately')
  assert.ok(snap.windows.every((w) => w.live === true))
  assert.ok(seen.length >= 2, 'per-window listeners were notified on change')

  // anonymous takers (no workerId) keep old aggregate behaviour but do not invent a window
  const anon = inbox.take(50)
  await new Promise((r) => setTimeout(r, 80))
  assert.deepEqual(inbox.presenceSnapshot().windows.map((w) => w.workerId).sort(), ['win:1', 'win:2'], 'anonymous take adds no window entry')
  await a; await b; await anon
  const legacy = []
  inbox.subscribePresence((live) => legacy.push(live))
  assert.equal(typeof legacy[0], 'boolean', 'legacy subscribePresence stays boolean')
  off()
  inbox.dispose()
  assert.equal(inbox.presenceSnapshot().live, false, 'dispose clears presence')
  assert.equal(inbox.snapshot().disposed, true)
}

console.log('OK ao17 per-window presence: take(workerId) tracks windows separately, aggregate boolean unchanged, snapshot/presenceSnapshot expose windows + headlessReady')
// --- AO-17 P2 batch 32: headlessReady derives from the single inbox consumer (anonymous long-poll = IDE main's loop) ---
{
  const { createInbox: createInbox32 } = await import('../src/kernel/capability/inbox.ts')
  const i32 = createInbox32()
  assert.equal(i32.presenceSnapshot().headlessReady, false, 'fresh inbox: headlessReady false (no consumer has polled yet)')
  // a windowed take (workerId present) is NOT the headless consumer
  const w32 = i32.take(60, { workerId: 'win:1' })
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(i32.presenceSnapshot().headlessReady, false, 'a windowed take alone does not mark headlessReady')
  await w32
  // anonymous take = IDE main loop (owns the headless executor + LSH)
  const seen32 = []
  const off32 = i32.subscribeWindowPresence((s) => seen32.push(s))
  const h32 = i32.take(80)
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(i32.presenceSnapshot().headlessReady, true, 'anonymous long-poll → headlessReady true')
  assert.equal(i32.snapshot().headlessReady, true, 'snapshot().headlessReady agrees')
  assert.equal(seen32.at(-1)?.headlessReady, true, 'window-presence listeners were notified of the headless flip')
  await h32
  off32()
  i32.dispose()
  assert.equal(i32.presenceSnapshot().headlessReady, false, 'dispose clears headlessReady')
  console.log('OK ao17-p2 batch32 headlessReady: anonymous inbox long-poll (IDE main single consumer) → headlessReady true in presenceSnapshot/snapshot + listener notified; windowed-only take stays false; dispose clears')
}