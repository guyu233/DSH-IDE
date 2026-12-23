#!/usr/bin/env node
/**
 * AO-17 P0 — centralized dispatcher decision matrix (plan 33 §5.2/§5.3) + inbox target/required/workerId.
 */
import assert from 'node:assert/strict'
import { createInbox } from '../src/kernel/capability/inbox.ts'
import { decideDispatch, isReadOnlySafe, workerIdForWindow, headlessWorkerId } from '../src/kernel/capability/dispatcher.ts'
import { createWindowRegistry } from '../src/kernel/capability/window-registry.ts'

const W = (windowId, workspace, focused, state = 'ready', seq = 1) => ({ windowId, workspace, focused, state, seq })
const wins = () => [W('w1', 'c:/work/a', false, 'ready', 1), W('w2', 'c:/work/b', true, 'ready', 2), W('w3', 'c:/work/a', false, 'closing', 3)]

// ---- matrix -------------------------------------------------------------
// 1. explicit windowId wins over workspace and focus; closing/unknown → typed error (no fallback)
assert.deepEqual(decideDispatch({ capability: 'ide.openFile', target: { windowId: 'w1' }, required: 'ui' }, wins()), { kind: 'window', workerId: 'win:w1', window: wins()[0], reason: 'explicit-window' })
assert.deepEqual(decideDispatch({ capability: 'ide.openFile', target: { windowId: 'w3' }, required: 'ui' }, wins()).code, 'target-unavailable')
assert.deepEqual(decideDispatch({ capability: 'ide.openFile', target: { windowId: 'nope' } }, wins()).code, 'target-unavailable')
assert.deepEqual(decideDispatch({ capability: 'ide.openFile', target: { windowId: 'w2', workspace: 'c:/work/a' } }, wins()).workerId, 'win:w2')

// 2. workspace: same-workspace ready wins even if unfocused; unknown workspace never crosses for ui
const same = decideDispatch({ capability: 'ide.bus', target: { workspace: 'C:\\Work\\A' }, required: 'ui' }, wins())
assert.equal(same.kind, 'window'); assert.equal(same.window.windowId, 'w1'); assert.equal(same.reason, 'same-workspace')
assert.equal(decideDispatch({ capability: 'ide.bus', target: { workspace: 'c:/work/zzz' }, required: 'ui' }, wins()).code, 'target-unavailable')
// readOnly-safe with unknown workspace also does not silently cross (explicit workspace is a strict constraint)
assert.equal(decideDispatch({ capability: 'ide.diagnostics', target: { workspace: 'c:/work/zzz' }, required: 'any' }, wins()).code, 'target-unavailable')
// required:headless → headless regardless of windows (never sent to a window); UI-only capability + headless → typed error
const hl = decideDispatch({ capability: 'ide.context', target: { workspace: 'c:/work/zzz' }, required: 'headless' }, wins())
assert.deepEqual(hl, { kind: 'headless', workerId: 'headless:host', reason: 'headless-required' })
assert.equal(decideDispatch({ capability: 'ide.openFile', required: 'headless' }, wins()).code, 'target-unavailable')

// 3. no target → focused window
const foc = decideDispatch({ capability: 'ide.openFile', required: 'ui' }, wins())
assert.equal(foc.window.windowId, 'w2'); assert.equal(foc.reason, 'focused-window')

// 4. headless required with no targets → headless
assert.equal(decideDispatch({ capability: 'ide.buffers', required: 'headless' }, wins()).kind, 'headless')

// 5. read-only safe fallback to any ready window when nothing focused
const noFocus = [W('w1', 'c:/work/a', false, 'ready', 1), W('w2', 'c:/work/b', false, 'ready', 2)]
const ro = decideDispatch({ capability: 'ide.diagnostics', required: 'any' }, noFocus)
assert.equal(ro.kind, 'window'); assert.equal(ro.window.windowId, 'w1'); assert.equal(ro.reason, 'read-only-fallback')
// UI capability without any window → typed no-window; non-UI read-only with no window → no-window-for-capability
assert.equal(decideDispatch({ capability: 'ide.openFile', required: 'ui' }, []).code, 'no-window')
assert.equal(decideDispatch({ capability: 'ide.diagnostics', required: 'any' }, []).code, 'no-window-for-capability')
assert.equal(isReadOnlySafe('ide.searchView'), true); assert.equal(isReadOnlySafe('ide.bus'), false)
assert.equal(workerIdForWindow('w1'), 'win:w1'); assert.equal(headlessWorkerId('ts'), 'headless:ts')

// ---- inbox target/required/workerId round-trip ---------------------------
{
  const inbox = createInbox()
  const p = inbox.ask('ide.openFile', { path: 'a.ts' }, { timeoutMs: 5000, target: { windowId: 'w1', workspace: 'C:/Work/A' }, required: 'ui' })
  const job = await inbox.take(1000, { workerId: 'win:w1' })
  assert.ok(job, 'job delivered'); assert.deepEqual(job.target, { windowId: 'w1', workspace: 'C:/Work/A' }); assert.equal(job.required, 'ui')
  // wrong worker cannot settle
  assert.equal(inbox.complete({ id: job.id, ok: true, value: 1, workerId: 'win:w2' }).ok, false)
  assert.equal(inbox.complete({ id: job.id, ok: true, value: 1, workerId: 'win:w1' }).ok, true)
  assert.deepEqual(await p, 1)
  // bad target/required are dropped rather than stored
  const p2 = inbox.ask('ide.diagnostics', {}, { timeoutMs: 5000, target: { windowId: '', workspace: 42 }, required: 'bogus' })
  const j2 = await inbox.take(1000)
  assert.equal(j2.target, undefined); assert.equal(j2.required, undefined)
  inbox.complete({ id: j2.id, ok: true, value: null }); await p2
  inbox.dispose()
  // dispatcher works directly over registry windows
  const reg = createWindowRegistry()
  reg.apply({ type: 'opened', windowId: 'wa', workspace: 'C:/Work/A', focused: true }); reg.apply({ type: 'ready', windowId: 'wa' })
  assert.equal(decideDispatch({ capability: 'ide.openFile', required: 'ui' }, reg.list()).window.windowId, 'wa')
}

console.log('OK ao17 dispatcher: decision matrix (explicit/same-workspace/focused/readonly-fallback/headless/typed errors) + inbox target/required/workerId check')
