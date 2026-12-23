#!/usr/bin/env node
/**
 * AO-17 P0 — IDE-main centralized capability dispatcher (plan 33 §5.3).
 * Pure-logic checks on dshCapabilityDispatcher.ts + source wiring gates.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const read = (p) => readFileSync(join(repoRoot, p), 'utf8')

const mod = await import(new URL('../../../../packages/workbench/src/vs/platform/dsh/electron-main/dshCapabilityDispatcher.ts', import.meta.url).href)
const { decideDshDispatch, createDshCapabilityDispatcher } = mod
const W = (windowId, workspace, focused) => ({ windowId, workspace, focused })

// ---- decision order -------------------------------------------------------
const wins = [W('win:1', 'c:/work/a', false), W('win:2', 'c:/work/b', true)]
assert.equal(decideDshDispatch({ capability: 'ide.openFile', target: { windowId: 'win:1' } }, wins).windowId, 'win:1')
assert.equal(decideDshDispatch({ capability: 'ide.openFile', target: { windowId: 'win:9' } }, wins).code, 'target-unavailable')
assert.equal(decideDshDispatch({ capability: 'ide.bus', target: { workspace: 'C:\\Work\\A' } }, wins).windowId, 'win:1')
assert.equal(decideDshDispatch({ capability: 'ide.bus', target: { workspace: 'c:/work/zzz' } }, wins).code, 'target-unavailable')
assert.equal(decideDshDispatch({ capability: 'ide.openFile' }, wins).windowId, 'win:2', 'focused window')
assert.equal(decideDshDispatch({ capability: 'ide.openFile' }, []).code, 'no-window')
assert.equal(decideDshDispatch({ capability: 'ide.context' }, []).code, 'no-window-for-capability')
assert.equal(decideDshDispatch({ capability: 'ide.diagnostics' }, []).kind, 'headless', 'AO-17 P2: windowless diagnostics goes to LSH')
assert.equal(decideDshDispatch({ capability: 'ide.diagnostics' }, []).reason, 'lsh-fallback')
assert.equal(decideDshDispatch({ capability: 'ide.context', required: 'headless' }, wins).kind, 'headless')
assert.equal(decideDshDispatch({ capability: 'ide.openFile', required: 'headless' }, wins).code, 'target-unavailable')
assert.equal(decideDshDispatch({ capability: 'ide.diagnostics' }, [W('win:1', 'c:/work/a', false)]).windowId, 'win:1', 'read-only fallback')

// ---- dispatcher: send, workerId check, timeout, error propagation --------
{
  const sent = [], reports = []
  let windows = wins
  const disp = createDshCapabilityDispatcher({
    windows: () => windows,
    send: (windowId, job) => sent.push({ windowId, job }),
    report: (r) => { reports.push(r); return Promise.resolve() },
    timeoutMs: 60,
  })
  const d1 = disp.dispatch({ id: 'j1', capability: 'ide.openFile', args: { path: 'a.ts' } })
  assert.equal(d1.windowId, 'win:2'); assert.equal(sent.length, 1); assert.equal(sent[0].job.id, 'j1')
  assert.equal(typeof sent[0].job.correlationId, 'string')
  assert.equal(disp.acceptResult('win:1', { id: 'j1', ok: true, value: 1 }).ok, false, 'wrong worker rejected')
  assert.equal(disp.acceptResult('win:2', { id: 'j1', ok: true, value: 42 }).ok, true)
  await new Promise((r) => setTimeout(r, 10))
  assert.deepEqual(reports.at(-1), { id: 'j1', ok: true, value: 42 })
  assert.equal(disp.acceptResult('win:2', { id: 'nope', ok: true }).ok, false)
  windows = []
  const d2 = disp.dispatch({ id: 'j2', capability: 'ide.openFile', args: {} })
  assert.equal(d2.code, 'no-window'); assert.equal(sent.length, 1)
  windows = wins
  disp.dispatch({ id: 'j3', capability: 'ide.diagnostics', args: {} })
  await new Promise((r) => setTimeout(r, 120))
  assert.equal(reports.at(-1).id, 'j3'); assert.equal(reports.at(-1).ok, false)
  assert.equal(disp.acceptResult('win:2', { id: 'j3', ok: true }).ok, false, 'timed out job no longer pending')
  const d4 = disp.dispatch({ id: 'j4', capability: 'ide.context', args: {}, required: 'headless' })
  assert.equal(d4.kind, 'headless')
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(reports.at(-1).id, 'j4'); assert.ok(/headless/.test(reports.at(-1).error))
  assert.equal(disp.snapshot().pending, 0)
}

// ---- source wiring gates --------------------------------------------------
const main = read('packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts')
const app = read('packages/workbench/src/vs/code/electron-main/app.ts')
const contrib = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts')
const proto = read('packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts')
const ipcMain = read('packages/workbench/src/vs/base/parts/ipc/electron-main/ipcMain.ts')

assert.match(main, /startCapabilityDispatch\(windowsMainService\)/, 'main starts the single dispatch loop')
assert.match(main, /pollCapability\(25_000\)/, 'main polls the Host inbox')
assert.match(main, /dispatcher\.dispatch\(/, 'main dispatches jobs through the dispatcher')
assert.match(main, /noteWorkerReady\(/, 'main tracks worker readiness')
assert.match(main, /acceptCapabilityResult\(/, 'main accepts renderer results')
assert.match(app, /DSH_CAPABILITY_WORKER_READY_CHANNEL/, 'app registers worker ready IPC')
assert.match(app, /DSH_CAPABILITY_RESULT_CHANNEL/, 'app registers result IPC')
assert.ok(app.includes('noteWorkerReady'), 'app calls noteWorkerReady')
assert.ok(app.includes('acceptCapabilityResult'), 'app calls acceptCapabilityResult')
assert.match(contrib, /DSH_CAPABILITY_DISPATCH_CHANNEL/, 'renderer listens to dispatch channel')
assert.match(contrib, /DSH_CAPABILITY_RESULT_CHANNEL/, 'renderer posts result')
assert.match(contrib, /DSH_CAPABILITY_WORKER_READY_CHANNEL/, 'renderer announces readiness')
assert.doesNotMatch(contrib, /pollCapability/, 'renderer no longer long-polls the inbox itself')
for (const ch of ['dsh-ide:capability-dispatch', 'dsh-ide:capability-result', 'dsh-ide:capability-worker-ready']) {
  assert.ok(proto.includes(ch), 'protocol declares ' + ch)
  assert.ok(ipcMain.includes(ch), 'validatedIpcMain whitelists ' + ch)
}

console.log('OK ao17 main dispatcher: decision order + dispatcher send/workerId/timeout/error + main single-consumer wiring (app/ipcMain/contribution/protocol)')