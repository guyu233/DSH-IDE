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

// --- P1 batch 18: windowless UI job auto-open policy (plan 33 §5.4/§6.2), pure decideAutoOpenWindow ---
{
  const { decideAutoOpenWindow } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshBackgroundLifecycle.ts', import.meta.url).href)
  const base = { decisionKind: 'error', errorCode: 'no-window', capability: 'ide.openFile', workspace: 'D:/proj', backgroundState: 'windowless', autoOpenEnabled: true }
  const yes = decideAutoOpenWindow(base)
  assert.equal(yes.open, true, 'windowless UI job auto-opens when the setting is on'); assert.equal(yes.focus, false, 'auto-open never steals focus'); assert.equal(yes.workspace, 'D:/proj'); assert.equal(yes.reason, 'auto-open-workspace')
  // trimmed/blank workspace: whitespace-only behaves like no workspace
  assert.equal(decideAutoOpenWindow({ ...base, workspace: '  D:/proj  ' }).workspace, 'D:/proj')
  const any = decideAutoOpenWindow({ ...base, workspace: undefined }); assert.equal(any.open, true); assert.equal(any.workspace, undefined); assert.equal(any.reason, 'auto-open-any')
  assert.equal(decideAutoOpenWindow({ ...base, workspace: '   ' }).reason, 'auto-open-any')
  // setting off → disabled-by-setting, still no focus
  const off = decideAutoOpenWindow({ ...base, autoOpenEnabled: false }); assert.equal(off.open, false); assert.equal(off.focus, false); assert.equal(off.reason, 'disabled-by-setting')
  // explicit quit (stopped) is never reopened; ready/reaping are not windowless
  const stopped = decideAutoOpenWindow({ ...base, backgroundState: 'stopped' }); assert.equal(stopped.open, false); assert.equal(stopped.reason, 'explicitly-quit')
  for (const st of ['ready', 'reaping']) { const r = decideAutoOpenWindow({ ...base, backgroundState: st }); assert.equal(r.open, false); assert.equal(r.reason, 'not-windowless') }
  // only a typed no-window error from a window-routed UI job qualifies
  assert.equal(decideAutoOpenWindow({ ...base, decisionKind: 'window' }).reason, 'not-a-windowless-ui-job')
  assert.equal(decideAutoOpenWindow({ ...base, decisionKind: 'headless' }).reason, 'not-a-windowless-ui-job')
  assert.equal(decideAutoOpenWindow({ ...base, errorCode: 'no-window-for-capability' }).reason, 'not-a-windowless-ui-job')
  assert.equal(decideAutoOpenWindow({ ...base, errorCode: undefined }).reason, 'not-a-windowless-ui-job')
  // wiring: main service calls the pure policy and reads the env knob; config + launch carry the setting
  const main = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main, /decideAutoOpenWindow\(\{/, 'dispatch loop must use decideAutoOpenWindow')
  assert.match(main, /DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW/, 'env knob read in main service')
  assert.match(main, /dshLink\.launch\(autoOpen\.workspace, \{ focus: false \}\)/, 'auto-open launches with focus:false')
  const cfg = fs.readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8')
  assert.match(cfg, /backgroundAutoOpenWindow: z\.boolean\(\)/)
  const launchSrc = fs.readFileSync(new URL('../src/adapters/runtime/launch.ts', import.meta.url), 'utf8')
  assert.match(launchSrc, /DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW = background\.autoOpenWindow \? '1' : '0'/, 'launch stamps auto-open setting as 1/0')
  const idx = fs.readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(idx, /backgroundAutoOpenWindow\?: boolean/, 'apply accepts backgroundAutoOpenWindow')
  console.log('OK ao17-p1 batch18 auto-open policy: no-window+windowless+enabled → open focus:false (workspace trimmed / any); disabled-by-setting; explicitly-quit; not-windowless; typed-error filter; main wiring + config key')
}

// --- P1 batch 25: before-quit flushes expected.exit notify before quitting (bounded wait, deferred quit) ---
{
  const bg = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshBackgroundLifecycle.ts', import.meta.url).href)
  assert.equal(typeof bg.createDshQuitNotifier, 'function')
  const sleep = (ms) => new Promise(r => setTimeout(r, ms))
  // 1) notify resolves quickly → first beforeQuit defers (returns true), quit is called exactly once after the notify settles
  let notifies = 0, quits = 0, order = []
  let qn = bg.createDshQuitNotifier({ notify: async () => { notifies++; order.push('notify:start'); await sleep(15); order.push('notify:end') }, quit: () => { quits++; order.push('quit') } })
  assert.equal(qn.pending(), false)
  assert.equal(qn.beforeQuit(), true, 'first before-quit must preventDefault'); assert.equal(qn.pending(), true)
  // a second quit request during the flush is still deferred and does not start a second notify
  assert.equal(qn.beforeQuit(), true); assert.equal(notifies, 1)
  await sleep(60)
  assert.equal(notifies, 1); assert.equal(quits, 1); assert.deepEqual(order, ['notify:start', 'notify:end', 'quit'])
  assert.equal(qn.pending(), false)
  // re-quit pass is let through (returns false, no further preventDefault)
  assert.equal(qn.beforeQuit(), false); assert.equal(quits, 1)
  assert.equal(qn.beforeQuit(), true, 'a later real quit again defers once'); await sleep(80); assert.equal(quits, 2)
  // 2) notify rejects → onError called, quit still happens after it settles (never hangs)
  let errs = [], q2 = 0
  qn = bg.createDshQuitNotifier({ notify: async () => { await sleep(5); throw new Error('host gone') }, quit: () => { q2++ }, onError: (e) => errs.push(String(e && e.message)) })
  assert.equal(qn.beforeQuit(), true); await sleep(40); assert.equal(q2, 1); assert.equal(errs.length, 1); assert.match(errs[0], /host gone/)
  // 3) notify never resolves → bounded by timeoutMs, then quit anyway
  let q3 = 0; const t0 = Date.now()
  qn = bg.createDshQuitNotifier({ notify: () => new Promise(() => {}), quit: () => { q3++ }, timeoutMs: 40 })
  assert.equal(qn.beforeQuit(), true)
  await sleep(120); assert.equal(q3, 1, 'quit must not wait forever for a hung notify'); assert.ok(Date.now() - t0 < 1000)
  // 4) notify throws synchronously → quit still called, onError reported
  let q4 = 0, e4 = 0
  qn = bg.createDshQuitNotifier({ notify: () => { throw new Error('sync boom') }, quit: () => { q4++ }, onError: () => { e4++ } })
  assert.equal(qn.beforeQuit(), true); assert.equal(q4, 1); assert.equal(e4, 1)
  // 5) default timeout 500ms: a never-settling notify quits after ~500ms (allow generous slack)
  let q5 = 0; const t5 = Date.now()
  qn = bg.createDshQuitNotifier({ notify: () => new Promise(() => {}), quit: () => { q5++ } }); qn.beforeQuit()
  await sleep(60); assert.equal(q5, 0, 'still waiting inside the bound'); await sleep(700); assert.equal(q5, 1); assert.ok(Date.now() - t5 >= 450)
  // static wiring: main service defers before-quit via the notifier and no longer fire-and-forgets not expected.exit
  const mainSrc = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(mainSrc, /createDshQuitNotifier\(\{/)
  assert.match(mainSrc, /if \(quitNotifier\.beforeQuit\(\)\) event\.preventDefault\(\);/)
  assert.match(mainSrc, /notify: \(\) => dshLink\.notifyIde\(\{ kind: DSH_IDE_NOTIFY_EXPECTED_EXIT \}\)/)
  assert.doesNotMatch(mainSrc, /void dshLink\.notifyIde\(\{ kind: DSH_IDE_NOTIFY_EXPECTED_EXIT \}\)\.catch/)
  console.log('OK ao17-p1 batch25 expected.exit flush: beforeQuit defers once → notify settles → quit exactly once (re-quit pass let through); reject/timeout/sync-throw still quit with onError; default 500ms bound; main service wired (preventDefault + no fire-and-forget)')
}
