#!/usr/bin/env node
/** AO-17 P1 — windowless background lifecycle state machine (plan 33 §6.2); offline, fake ports. */
import assert from 'node:assert/strict'
const { createDshBackgroundLifecycle } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshBackgroundLifecycle.ts', import.meta.url).href)
const waitFor = async (pred, ms = 1500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred()) return true; await new Promise(r => setTimeout(r, 10)) } return pred() }
let quits = 0, keep = false
const mk = (idleMs) => createDshBackgroundLifecycle({ quit: () => { quits++ }, setKeepAlive: (on) => { keep = on }, idleMs })

// 1) normal window lifecycle
let lc = mk(60_000)
assert.equal(lc.state(), 'ready')
lc.windowClosed(2); assert.equal(lc.state(), 'ready'); assert.equal(keep, false)
lc.windowClosed(0); assert.equal(lc.state(), 'windowless'); assert.equal(keep, true)
lc.windowOpened(); assert.equal(lc.state(), 'ready'); assert.equal(keep, false)

// 2) idle reap after idleMs with no activity
quits = 0; lc = mk(80); lc.windowClosed(0); assert.equal(lc.state(), 'windowless')
assert.ok(await waitFor(() => lc.state() === 'reaping'), 'idle reap reached'); assert.equal(keep, false); assert.equal(quits, 1)

// 3) activity resets the idle timer
quits = 0; lc = mk(80); lc.windowClosed(0)
await new Promise(r => setTimeout(r, 40)); lc.activity(); await new Promise(r => setTimeout(r, 40)); lc.activity()
await new Promise(r => setTimeout(r, 40)); assert.equal(lc.state(), 'windowless', 'activity postponed reaping'); assert.equal(quits, 0)
assert.ok(await waitFor(() => lc.state() === 'reaping'), 'reap after activity stops'); assert.equal(quits, 1)

// 4) explicit quit stops and is not resurrected
quits = 0; lc = mk(60_000); lc.windowClosed(0); lc.explicitQuit()
assert.equal(lc.state(), 'stopped'); assert.equal(keep, false); assert.equal(quits, 1)
lc.windowClosed(0); assert.equal(lc.state(), 'stopped'); assert.equal(quits, 1, 'no background resurrection after explicit quit')

// 5) idleMs 0 → reap immediately on last window close
quits = 0; lc = mk(0); lc.windowClosed(0); assert.equal(lc.state(), 'reaping'); assert.equal(keep, false); assert.equal(quits, 1)

// 6) dispose clears keep-alive without quitting
quits = 0; lc = mk(60_000); lc.windowClosed(0); lc.dispose(); assert.equal(lc.state(), 'stopped'); assert.equal(keep, false); assert.equal(quits, 0)
console.log('OK ao17-p1 windowless background lifecycle: last-window keepalive, idle reap, activity reset, explicit quit stops, idleMs 0, dispose')

// --- P1 batch 6: onQuitRequested (Electron before-quit) stops keep-alive without calling quit ---
{
  let quits = 0, keep = false
  const lc = createDshBackgroundLifecycle({ quit: () => { quits++ }, setKeepAlive: (on) => { keep = on }, idleMs: 60_000 })
  lc.windowClosed(0); assert.equal(lc.state(), 'windowless'); assert.equal(keep, true)
  lc.onQuitRequested(); assert.equal(lc.state(), 'stopped'); assert.equal(keep, false); assert.equal(quits, 0, 'before-quit hook must not re-enter quit')
  lc.windowClosed(0); assert.equal(lc.state(), 'stopped'); assert.equal(keep, false, 'no keep-alive after explicit quit request')
  lc.onQuitRequested(); assert.equal(quits, 0)
  console.log('OK ao17-p1 onQuitRequested: before-quit clears keep-alive and stops idle timer without calling quit; no resurrection')
}
