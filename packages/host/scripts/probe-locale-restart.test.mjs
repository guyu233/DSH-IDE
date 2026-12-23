#!/usr/bin/env node
/**
 * AO-16 — kernel restartForLocale: kill live IDE tree, wait, cold-restart with all windows restored.
 * Uses createKernel() with a fake RuntimePort only (no processes spawned).
 */
import assert from 'node:assert/strict'
const { createKernel } = await import('../src/kernel/create.ts')

const clock = { now: () => 1_800_000_000_000 }
const trace = () => {}

function makeRuntime() {
  const calls = { launch: [], forceKill: [], waitForExit: [] }
  let alivePid = null
  let nextPid = 1111
  const runtime = {
    process: {
      isAlive: (pid) => pid === alivePid,
      gracefulTerminate: () => true,
      forceKillTree: (pid, reason) => { calls.forceKill.push({ pid, reason }); if (pid === alivePid) alivePid = null; return true },
      waitForExit: async (pid) => { calls.waitForExit.push(pid); return pid !== alivePid },
      createHandle: () => ({ terminate: () => {}, waitForExit: async () => true }),
      installHostExitHooks: () => () => {},
    },
    install: {
      installPrepare: async () => ({ ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0', cliJs: '/fake/app/out/cli.js' } }),
      assertReadyStamp: () => ({ ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0', cliJs: '/fake/app/out/cli.js' } }),
      ensureHostPeers: () => ({ ok: true, linked: [] }),
    },
    launch: {
      resolveLiveIdePid: () => alivePid,
      launch: async (input) => {
        const pid = nextPid; nextPid += 1000; alivePid = pid
        calls.launch.push({ kind: input.kind, extraArgs: [...input.extraArgs], locale: input.locale ?? null, pid })
        if (typeof input.trackIde === 'function') input.trackIde(pid)
        return { pid, reused: false, kind: input.kind, userDataDir: '/fake/userdata' }
      },
    },
    appDir: { resolve: () => '/fake/app' },
    state: (() => { const state = { target: null, lastSurface: null, path: '/fake/startup-window.json' }; return {
      readStartupState: () => state,
      writeStartupState: (patch) => { Object.assign(state, patch); return { ok: true, target: state.target, lastSurface: state.lastSurface } },
      readBorrowManifest: () => null,
      userDataDir: () => '/fake/userdata',
      borrowManifestPath: () => '/fake/borrow-manifest.json',
    } })(),
    sampler: { snapshot: async () => ({ diff: { ok: true, anomalies: [] }, samples: [], sampledAt: 1, watermarks: {} }) },
  }
  return { runtime, calls }
}

// 1) No live IDE → restartForLocale skips without killing/launching.
{
  const { runtime, calls } = makeRuntime()
  const kernel = createKernel({ runtime, clock, trace })
  await kernel.install('probe')
  const out = await kernel.restartForLocale('locale-change')
  assert.equal(out.ok, false, 'no live IDE → restart skipped')
  assert.equal(calls.forceKill.length, 0)
  assert.equal(calls.launch.length, 0)
  await kernel.teardown('probe')
}

// 2) Live IDE → kill + wait + restart with restoreWindows=all and a fresh pid.
{
  const { runtime, calls } = makeRuntime()
  const kernel = createKernel({ runtime, clock, trace })
  await kernel.install('probe')
  const started = await kernel.start('probe')
  assert.equal(started.ok, true)
  const firstPid = started.pid
  assert.equal(kernel.getIdePid(), firstPid)
  const restarted = await kernel.restartForLocale('locale-change')
  assert.equal(restarted.ok, true, 'restartForLocale ok: ' + JSON.stringify(restarted))
  assert.notEqual(restarted.pid, firstPid, 'restart spawns a fresh IDE pid')
  assert.deepEqual(calls.forceKill, [{ pid: firstPid, reason: 'locale-change' }], 'kills the previous IDE tree')
  assert.deepEqual(calls.waitForExit, [firstPid], 'waits for the old pid to exit')
  assert.equal(calls.launch.length, 2)
  assert.equal(calls.launch[1].kind, 'cold', 'restart is a cold launch')
  assert.ok(calls.launch[1].extraArgs.includes('--dsh-restore-windows=all'), 'restart restores all windows')
  assert.equal(kernel.getIdePid(), restarted.pid, 'kernel tracks the new pid')
  await kernel.teardown('probe')
}

console.log('OK locale restart: kill → waitForExit → cold start with --dsh-restore-windows=all; skipped without live IDE')