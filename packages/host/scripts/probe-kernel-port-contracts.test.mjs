#!/usr/bin/env node
/**
 * W4.1 P2 — kernel port contracts (fake adapters, no fs / no Electron).
 *
 * Directly imports kernel/** and drives the five-module port contract with
 * in-memory fakes. This file is the single consumer-visible specification of
 * the port shapes; it never imports a real adapter.
 *
 * Sections: M1 lifecycle kernel, M2 process ownership, M3 config authority,
 * M4 capability policy, M5 bridge command registry.
 */
import assert from 'node:assert/strict'

const { createLifecycleKernel } = await import('../src/kernel/lifecycle/controller.ts')
const { createProcessRegistry } = await import('../src/kernel/process/registry.ts')
const { createProcessOwnership } = await import('../src/kernel/process/ownership.ts')
const { createConfigAuthority } = await import('../src/kernel/config/authority.ts')
const { normalizeStartupTarget, resolveStartupLaunch, restoreModeForStartupTarget } = await import('../src/kernel/config/startup-policy.ts')

// ---- shared fake builders ------------------------------------
function makeControl() {
	const calls = []
	const handles = []
	const control = {
		calls,
		handles,
		isAlive: (pid) => { calls.push('isAlive:' + pid); return true },
		gracefulTerminate: (pid) => { calls.push('gracefulTerminate:' + pid); return true },
		forceKillTree: (pid) => { calls.push('forceKillTree:' + pid); return true },
		waitForExit: async (pid) => { calls.push('waitForExit:' + pid); return true },
		createHandle: (pid) => {
			const h = { pid, terminate: () => calls.push('handle.terminate:' + pid), waitForExit: async () => true }
			handles.push(h)
			return h
		},
		installHostExitHooks: (onExit) => { calls.push('installHostExitHooks'); return () => {} },
	}
	return control
}

function makeState(initial = { target: null, lastSurface: null, path: '/fake/startup-window.json' }) {
	let stored = { ...initial }
	let failNext = false
	return {
		readStartupState: () => ({ ...stored }),
		writeStartupState: (patch) => {
			if (failNext) { failNext = false; return { ok: false, error: 'disk full' } }
			stored = { ...stored, ...patch }
			return { ok: true, target: stored.target, lastSurface: stored.lastSurface }
		},
		readBorrowManifest: () => null,
		userDataDir: () => '/fake/userdata',
		borrowManifestPath: () => '/fake/borrow-manifest.json',
		_failNextWrite: () => { failNext = true },
		_snapshot: () => stored,
	}
}

function makeRuntime(opts = {}) {
	const state = makeState()
	const control = makeControl()
	let installOk = opts.installOk !== false
	let launchOutcome = opts.launchOutcome ?? { pid: 4242, reused: false, kind: 'cold', userDataDir: '/fake/userdata', borrow: { runtimeDir: '/fake/rt' } }
	const counts = { install: 0, launch: 0, stateWrite: 0, sampler: 0 }
	const runtime = {
		process: control,
		install: {
			installPrepare: async () => {
				counts.install += 1
				if (!installOk) return { ok: false, error: opts.installError ?? 'install boom' }
				return { ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0' } }
			},
			assertReadyStamp: () => ({ ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0' } }),
			ensureHostPeers: () => ({ ok: true, linked: [] }),
		},
		launch: {
			resolveLiveIdePid: () => null,
			launch: async () => { counts.launch += 1; return launchOutcome },
		},
		appDir: { resolve: () => '/fake/app' },
		state: {
			...state,
			writeStartupState: (patch) => { counts.stateWrite += 1; return state.writeStartupState(patch) },
		},
		sampler: { snapshot: async () => { counts.sampler += 1; return { diff: { ok: true, anomalies: [] }, samples: [], sampledAt: 1, watermarks: {} } } },
	}
	return { runtime, state, control, counts, setInstallOk: (v) => { installOk = v } }
}

const clock = { now: () => 1_700_000_000_000 }
const trace = () => {}

// =========================================================================
// M1 — createLifecycleKernel(fake).install/start/teardown
// =========================================================================
{
	const { runtime, counts } = makeRuntime()
	const k = createLifecycleKernel({ runtime, clock, trace })
	assert.equal(k.getState().phase, 'idle', 'M1 initial phase idle')

	// phase:'installing' is visible synchronously while install is in flight
	const pending = k.install('probe')
	assert.equal(k.getState().phase, 'installing', 'M1 phase installing during install')
	const installed = await pending
	assert.equal(installed.ok, true, 'M1 install ok')
	assert.equal(k.getState().phase, 'ready', 'M1 phase ready after install')
	assert.equal(counts.install, 1, 'M1 install port called once')

	const started = await k.start('probe')
	assert.equal(started.ok, true, 'M1 start ok')
	assert.equal(started.pid, 4242, 'M1 start returns launch pid')
	assert.equal(k.getState().phase, 'launched', 'M1 phase launched after cold start')
	assert.equal(counts.launch, 1, 'M1 launch port called once')

	const shutdown = k.getShutdown()
	for (const key of ['active', 'done', 'reason', 'startedAt', 'stages', 'totalMs']) {
		assert.ok(key in shutdown, 'M1 getShutdown has ' + key)
	}
	assert.equal(Array.isArray(shutdown.stages), true, 'M1 getShutdown stages array')

	const snap = await k.teardown('probe')
	assert.equal(snap.done, true, 'M1 teardown settles a done snapshot')
	assert.equal(k.getShutdown().done, true, 'M1 getShutdown reflects done')

	// refuse gate after disposal
	const refused = await k.start('after-teardown')
	assert.equal(refused.ok, false, 'M1 start after teardown refused')
	assert.equal(refused.error, 'plugin is unloading', 'M1 refuse error text')
}

// ==== M1 failure path ====================================
{
	const { runtime } = makeRuntime({ installOk: false, installError: 'install boom' })
	const k = createLifecycleKernel({ runtime, clock, trace })
	const outcome = await k.install('probe')
	assert.equal(outcome.ok, false, 'M1 failure install not ok')
	assert.equal(k.getState().phase, 'install-failed', 'M1 failure phase install-failed')
	assert.equal(k.getState().error, 'install boom', 'M1 failure carries original error')
}

// ==== M1 ready-stamp failure path ========================================
{
	const { runtime } = makeRuntime()
	runtime.install.assertReadyStamp = () => ({ ok: false, error: 'not ready' })
	const k = createLifecycleKernel({ runtime, clock, trace })
	const outcome = await k.start('probe')
	assert.equal(outcome.ok, false, 'M1 start blocked by ready stamp')
	assert.equal(outcome.error, 'not ready', 'M1 start error is ready.error')
	assert.equal(k.getState().phase, 'failed', 'M1 start failure phase failed')
}

// =========================================================================
// M2 — process registry (dedupe / reverse dispose / timeout) + ownership via fake ProcessControlPort
// =========================================================================
{
	const reg = createProcessRegistry()
	const order = []
	const a = reg.register({ kind: 'a', pid: 11, handle: { terminate: () => order.push('t:a'), waitForExit: async () => { order.push('w:a'); return true } } })
	const b = reg.register({ kind: 'b', pid: 12, handle: { terminate: () => order.push('t:b'), waitForExit: async () => { order.push('w:b'); return true } } })
	const dup = reg.register({ kind: 'b', pid: 12, handle: { terminate: () => {}, waitForExit: async () => true } })
	assert.equal(dup.id, b.id, 'M2 register dedupes kind+pid id')
	assert.equal(reg.list().length, 2, 'M2 registry has 2 rows')
	for (const row of [...reg.list()].reverse()) await reg.terminateRow(row.id, Date.now() + 1000)
	assert.deepEqual(order, ['t:b', 'w:b', 't:a', 'w:a'], 'M2 dispose is reverse registration order')
	assert.equal(reg.snapshot().live, 0, 'M2 snapshot live 0 after dispose')

	// timeout path: waitForExit never resolves -> terminateRow returns false and row stays live
	const reg2 = createProcessRegistry()
	let terminateCalls = 0
	const c = reg2.register({ kind: 'slow', pid: 13, handle: { terminate: () => { terminateCalls += 1 }, waitForExit: async () => false } })
	assert.equal(await reg2.terminateRow(c.id, Date.now() + 30), false, 'M2 terminateRow timeout returns false')
	assert.equal(terminateCalls, 1, 'M2 timeout still called terminate once')
}

// ==== M2 createProcessOwnership via fake ProcessControlPort ==============
{
	const control = makeControl()
	const own = createProcessOwnership({ control, trace: () => {} })
	own.trackIde(777)
	assert.equal(own.getIdePid(), 777, 'M2 trackIde sets ide pid')
	const snap = own.snapshotProcesses()
	assert.equal(snap.live, 1, 'M2 trackIde registers a live ide-main row')
	assert.equal(snap.entries[0].kind, 'ide-main', 'M2 ide-main row kind')
	const rec = own.registerProcess({ kind: 'sub', pid: 778, label: 'sub' })
	assert.equal(typeof rec.id, 'string', 'M2 registerProcess returns a record')
	assert.equal(own.noteProcessExit(778), true, 'M2 noteProcessExit marks the row')
	assert.equal(own.snapshotProcesses().live, 1, 'M2 only the ide-main row stays live')
	own.killRemaining('probe')
	assert.equal(control.calls.filter((c) => c.startsWith('forceKillTree:')).length, 1, 'M2 killRemaining uses control.forceKillTree')
	assert.equal(own.snapshotProcesses().live, 0, 'M2 killRemaining clears live rows')
}

// =========================================================================
// M3 — ConfigAuthority with in-memory StateStorePort
// =========================================================================
{
	const state = makeState()
	const authority = createConfigAuthority({ state, appDir: { resolve: () => '/fake/app' }, pluginRoot: '/fake/plugin' })
	assert.equal(authority.getStartup().target, 'desktop', 'M3 unknown state defaults target desktop')
	assert.equal(authority.getStartup().launchIde, false, 'M3 unknown state defaults launchIde false')
	assert.equal(authority.getStartup().source, 'default', 'M3 unknown state defaults source default')

	const set = authority.setStartup('ide')
	assert.equal(set.ok, true, 'M3 setStartup ide ok')
	assert.equal(authority.getStartup().launchIde, true, 'M3 setStartup ide -> getStartup().launchIde true')
	assert.equal(authority.getStartup().target, 'ide', 'M3 setStartup ide -> target ide')
	assert.equal(authority.getStartup().source, 'policy', 'M3 source becomes policy')

	const bad = authority.setStartup('everything')
	assert.equal(bad.ok, false, 'M3 bad value rejected')
	assert.equal(bad.code, 'bad-request', 'M3 bad value code bad-request')

	state._failNextWrite()
	const failed = authority.setStartup('desktop')
	assert.equal(failed.ok, false, 'M3 write failure rejected')
	assert.equal(failed.code, 'write-failed', 'M3 write failure code write-failed')
}

// ==== M3 pure policy functions ====================================
{
	assert.equal(normalizeStartupTarget('ide'), 'ide')
	assert.equal(normalizeStartupTarget('nope'), null)
	assert.equal(resolveStartupLaunch({}).target, 'desktop', 'M3 default target desktop')
	assert.equal(resolveStartupLaunch({ target: 'last', lastSurface: 'ide' }).launchIde, true)
	assert.equal(resolveStartupLaunch({ target: 'last', lastSurface: 'desktop' }).launchIde, false)
	assert.equal(restoreModeForStartupTarget('ide'), 'one')
	assert.equal(restoreModeForStartupTarget('desktop'), null)
}

console.log('OK kernel port contracts: M1 lifecycle + M2 process ownership + M3 config authority')
