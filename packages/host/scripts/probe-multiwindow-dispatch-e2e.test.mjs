#!/usr/bin/env node
/**
 * AO-17 P0 — multi-window capability dispatch: offline end-to-end.
 * Wires the real Host inbox + window registry + the IDE-main dispatcher purifier
 * (dshCapabilityDispatcher.ts) to two simulated renderer windows and proves that
 * a job routed by workspace/windowId never lands in the other window.
 */
import assert from 'node:assert/strict'
import { createInbox } from '../src/kernel/capability/inbox.ts'
import { createWindowRegistry } from '../src/kernel/capability/window-registry.ts'
const { decideDshDispatch } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshCapabilityDispatcher.ts', import.meta.url).href)

const registry = createWindowRegistry()
for (const [id, workspace, focused] of [['win:1', 'C:/Work/A', false], ['win:2', 'C:/Work/B', true]]) {
  assert.equal(registry.apply({ type: 'opened', windowId: id, workspace, focused }).ok, true)
  assert.equal(registry.apply({ type: 'ready', windowId: id }).ok, true)
}
const windows = () => registry.list().filter((w) => w.state === 'ready').map((w) => ({ windowId: w.windowId, workspace: w.workspace, focused: w.focused }))

const inbox = createInbox()
const delivered = { 'win:1': [], 'win:2': [] }
const results = []
const reports = []

// Simulated IDE-main dispatcher: decides the target window and 'sends' the job there.
async function mainDispatchOnce() {
  const job = await inbox.take(60)
  if (job === null) return null
  const decision = decideDshDispatch(job, windows())
  if (decision.kind !== 'window') { reports.push({ id: job.id, ok: false, error: decision.error }); inbox.complete({ id: job.id, ok: false, error: decision.error }); return decision }
  delivered[decision.windowId].push(job)
  return decision
}
// Simulated renderer window: executes the job and posts a result back to main.
function windowReply(windowId, value) {
  const job = delivered[windowId].shift()
  assert.ok(job, `window ${windowId} received a job`)
  const result = { id: job.id, ok: true, value }
  results.push({ windowId, result })
  return inbox.complete({ id: result.id, ok: true, value: result.value })
}

// 1) explicit workspace A → win:1, never win:2 (even though win:2 is focused)
{
  const pending = inbox.ask('ide.openFile', { path: 'a.ts' }, { timeoutMs: 5000, target: { workspace: 'C:/Work/A' }, required: 'ui' })
  const decision = await mainDispatchOnce()
  assert.equal(decision.windowId, 'win:1', 'workspace A routes to win:1')
  assert.equal(delivered['win:2'].length, 0, 'win:2 did not receive the job')
  assert.equal(windowReply('win:1', { opened: 'a.ts' }).ok, true)
  assert.deepEqual(await pending, { opened: 'a.ts' }, 'Host ask resolves with the A-window value')
}
// 2) no target → focused window win:2
{
  const pending = inbox.ask('ide.openFile', { path: 'b.ts' }, { timeoutMs: 5000, required: 'ui' })
  const decision = await mainDispatchOnce()
  assert.equal(decision.windowId, 'win:2', 'no target routes to the focused window')
  assert.equal(windowReply('win:2', { opened: 'b.ts' }).ok, true)
  assert.deepEqual(await pending, { opened: 'b.ts' })
}
// 3) explicit windowId win:1 while win:2 focused → win:1
{
  const pending = inbox.ask('ide.diagnostics', {}, { timeoutMs: 5000, target: { windowId: 'win:1' } })
  const decision = await mainDispatchOnce()
  assert.equal(decision.windowId, 'win:1', 'explicit windowId wins over focus')
  assert.equal(delivered['win:2'].length, 0)
  windowReply('win:1', { diagnostics: [] })
  assert.deepEqual(await pending, { diagnostics: [] })
}
// 4) read-only fallback: no focused window → any ready window answers
{
  registry.apply({ type: 'blur', windowId: 'win:2' })
  const pending = inbox.ask('ide.diagnostics', {}, { timeoutMs: 5000 })
  const decision = await mainDispatchOnce()
  assert.equal(decision.kind, 'window', 'read-only job still dispatched with no focused window')
  assert.ok(decision.reason === 'read-only-fallback')
  windowReply(decision.windowId, { diagnostics: [] })
  assert.deepEqual(await pending, { diagnostics: [] })
}
// 5) closing win:1 must not route workspace-A jobs there any more → typed error, no cross-window leak
{
  registry.apply({ type: 'closing', windowId: 'win:1' })
  const pending = inbox.ask('ide.openFile', { path: 'a.ts' }, { timeoutMs: 5000, target: { workspace: 'C:/Work/A' }, required: 'ui' })
  const decision = await mainDispatchOnce()
  assert.equal(decision.kind, 'error'); assert.equal(decision.code, 'target-unavailable')
  await assert.rejects(pending, /no ready window/)
  assert.equal(delivered['win:2'].length, 0, 'closed window A never falls to window B silently')
}

inbox.dispose()
console.log('OK ao17 multi-window dispatch e2e (offline): workspace/explicit/focused/read-only routes, closed-window typed error, no cross-window delivery')