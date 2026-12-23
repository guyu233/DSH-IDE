#!/usr/bin/env node
/**
 * AO-17 P0 — per-window auto-context routing (plan 33 §5.2).
 *   - inbox.notify passes windowId/workspace through to listeners (optional, additive)
 *   - auto-context remembers the last dirty window and asks ide.context with target.windowId
 *   - no windowId → the ask stays untargeted (focused-window fallback in the dispatcher)
 */
import assert from 'node:assert/strict'
import { createInbox } from '../src/kernel/capability/inbox.ts'
import { installIdeAutoContext } from '../src/adapters/dsh-channel/auto-context.ts'

// ---- inbox.notify carries the sender window identity ----------------------
{
  const inbox = createInbox()
  const seen = []
  inbox.subscribeNotify((event) => seen.push(event))
  assert.equal(inbox.notify({ kind: 'ide.context.dirty', windowId: 42, workspace: 'C:/Work/A' }).ok, true)
  assert.deepEqual(seen.at(-1), { kind: 'ide.context.dirty', windowId: 42, workspace: 'C:/Work/A' })
  assert.equal(inbox.notify({ kind: 'ide.context.dirty' }).ok, true)
  assert.deepEqual(seen.at(-1), { kind: 'ide.context.dirty' }, 'no windowId → event stays minimal')
  assert.equal(inbox.notify({ kind: 'x', windowId: 'nope' }).ok, true)
  assert.equal(seen.at(-1).windowId, undefined, 'non-integer windowId dropped')
  inbox.dispose()
}

// ---- auto-context: target.windowId follows the last dirty window ---------
{
  const asks = []
  const notifyListeners = []
  const presenceListeners = []
  const ctx = {
    effect(factory) { return factory() },
    inject(_deps, cb) { /* not needed: refresh runs on dirty notify */ },
  }
  const inbox = {
    ask: async (capability, args, exec) => { asks.push({ capability, args, exec }); return { activeFile: 'a.ts' } },
    subscribePresence: (listener) => { presenceListeners.push(listener); return () => {} },
    subscribeNotify: (listener) => { notifyListeners.push(listener); return () => {} },
  }
  const dispose = installIdeAutoContext(ctx, inbox, () => {})
  assert.equal(typeof notifyListeners[0], 'function')
  presenceListeners[0](true)
  await new Promise((r) => setTimeout(r, 450)) // boot force-refresh must finish and the 400ms dirty gate elapse
  asks.length = 0
  notifyListeners[0]({ kind: 'ide.context.dirty', windowId: 7, workspace: 'c:/work/a' })
  await new Promise((r) => setTimeout(r, 60))
  const first = asks.filter((a) => a.capability === 'ide.context').at(-1)
  assert.ok(first, 'dirty notify triggers an ide.context ask')
  assert.deepEqual(first.exec.target, { windowId: 'win:7', workspace: 'c:/work/a' }, 'ask routes to the window that reported')
  // a later notify from another window retargets
  await new Promise((r) => setTimeout(r, 500))
  notifyListeners[0]({ kind: 'ide.context.dirty', windowId: 9 })
  await new Promise((r) => setTimeout(r, 60))
  const second = asks.filter((a) => a.capability === 'ide.context').at(-1)
  assert.deepEqual(second.exec.target, { windowId: 'win:9', workspace: 'c:/work/a' }, 'windowId updates; workspace kept until replaced')
  dispose()
}

console.log('OK ao17 auto-context window target: inbox.notify passes windowId/workspace; ide.context ask carries target.windowId win:<n>')