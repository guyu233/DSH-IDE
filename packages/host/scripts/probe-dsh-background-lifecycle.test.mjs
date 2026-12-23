#!/usr/bin/env node
/** AO-17 P1 — windowless background lifecycle state machine (plan 33 §6.2); offline, fake ports. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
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

// --- P1 batch 17: in-flight headless work pins the windowless core (idle timer never reaps while work > 0) ---
{
  const { createDshBackgroundLifecycle } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshBackgroundLifecycle.ts', import.meta.url).href)
  let quits = 0, keep = false
  const lc = createDshBackgroundLifecycle({ quit: () => { quits++ }, setKeepAlive: (on) => { keep = on }, idleMs: 60 })
  lc.windowClosed(0)
  assert.equal(lc.state(), 'windowless'); assert.equal(keep, true)
  lc.beginWork(); assert.equal(lc.inFlight(), 1)
  await new Promise(r => setTimeout(r, 160))
  assert.equal(lc.state(), 'windowless', 'in-flight work blocks the idle reap')
  assert.equal(quits, 0); assert.equal(keep, true)
  lc.endWork(); assert.equal(lc.inFlight(), 0)
  await new Promise(r => setTimeout(r, 200))
  assert.equal(lc.state(), 'reaping', 'after the last job settles the idle timer re-arms and reaps')
  assert.equal(quits, 1); assert.equal(keep, false)
  // two concurrent jobs: reaping only resumes after both settle
  quits = 0; let keep2 = false
  const lc2 = createDshBackgroundLifecycle({ quit: () => { quits++ }, setKeepAlive: (on) => { keep2 = on }, idleMs: 60 })
  lc2.windowClosed(0); lc2.beginWork(); lc2.beginWork(); assert.equal(lc2.inFlight(), 2)
  await new Promise(r => setTimeout(r, 140)); assert.equal(quits, 0)
  lc2.endWork(); assert.equal(lc2.inFlight(), 1); await new Promise(r => setTimeout(r, 140)); assert.equal(quits, 0, 'one job still in flight keeps core alive')
  lc2.endWork(); await new Promise(r => setTimeout(r, 200)); assert.equal(quits, 1, 'reaps after the last job settles')
  // endWork with no work is a no-op; beginWork after explicit quit is ignored
  quits = 0; let keep3 = false
  const lc3 = createDshBackgroundLifecycle({ quit: () => { quits++ }, setKeepAlive: (on) => { keep3 = on }, idleMs: 60 })
  lc3.endWork(); assert.equal(lc3.inFlight(), 0)
  lc3.explicitQuit(); lc3.beginWork(); assert.equal(lc3.inFlight(), 0, 'stopped core ignores beginWork')
  lc3.windowClosed(0); await new Promise(r => setTimeout(r, 140)); assert.equal(quits, 1)
  // idleMs 0 is still immediate reap (no in-flight)
  quits = 0; let keep4 = false
  const lc4 = createDshBackgroundLifecycle({ quit: () => { quits++ }, setKeepAlive: (on) => { keep4 = on }, idleMs: 0 })
  lc4.windowClosed(0); assert.equal(lc4.state(), 'reaping'); assert.equal(quits, 1)
  // idle env: optional Host-config backgroundIdleMinutes becomes DSH_IDE_BACKGROUND_IDLE_MS (invalid/absent omitted)
  const { lshLaunchEnv } = await import('../src/adapters/runtime/launch.ts')
  assert.deepEqual(lshLaunchEnv({ idleMs: 300000 }), { DSH_IDE_LSH_IDLE_MS: '300000' })
  const config = fs.readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8')
  assert.match(config, /backgroundIdleMinutes: z\.number\(\)/)
  console.log('OK ao17-p1 batch17 background in-flight work: beginWork pins the windowless core (no reap while work>0); endWork re-arms; concurrent jobs counted; stopped core ignores; idleMs 0 unchanged; backgroundIdleMinutes config key present')
}
