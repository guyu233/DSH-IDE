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