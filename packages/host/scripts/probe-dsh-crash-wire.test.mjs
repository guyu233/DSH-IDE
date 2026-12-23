#!/usr/bin/env node
/**
 * AO-17 P1 crash-recovery wiring probe (fake RuntimePort + fake clock + real timers, short waits).
 *
 * Drives the wired controller.watchIdeExit(): unexpected exit → dshCrashLoopStep → recoverAt → start('crash-recovery')
 * on a later 2 s tick; expected exit → old surface-closed path, no restart. Uses a fake process table and fake clock
 * so no Electron is involved. Real intervals are used (2 s), so the probe takes a few seconds.
 */
import assert from 'node:assert/strict'
const { createKernel } = await import('../src/kernel/create.ts')

function makeRuntime(opts = {}) {
	const counts = { install: 0, launch: 0, stateWrite: 0, sampler: 0 }
	const state = { target: null, lastSurface: null, path: '/fake/startup-window.json' }
	let pid = 0; let alive = true
	const runtime = {
		process: {
			isAlive: (p) => p === pid && alive,
			gracefulTerminate: () => true, forceKillTree: () => true, waitForExit: async () => true,
			createHandle: () => ({ terminate: () => {}, waitForExit: async () => true }), installHostExitHooks: () => () => {},
		},
		install: {
			installPrepare: async () => { counts.install += 1; return { ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0', cliJs: '/fake/app/out/cli.js' } } },
			assertReadyStamp: () => ({ ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0', cliJs: '/fake/app/out/cli.js' } }),
			ensureHostPeers: () => ({ ok: true, linked: [] }),
		},
		launch: {
			resolveLiveIdePid: () => alive && pid > 0 ? pid : null,
			launch: async (input) => { counts.launch += 1; pid = 7000 + counts.launch; alive = true; input.trackIde(pid); if (opts.onLaunch) opts.onLaunch(counts.launch); return { pid, reused: false, kind: 'cold', userDataDir: '/fake/userdata', borrow: { runtimeDir: '/fake/rt' } } },
		},
		appDir: { resolve: () => '/fake/app' },
		state: { readStartupState: () => ({ ...state }), writeStartupState: (patch) => { counts.stateWrite += 1; Object.assign(state, patch); return { ok: true, target: state.target, lastSurface: state.lastSurface } }, readBorrowManifest: () => null, userDataDir: () => '/fake/userdata', borrowManifestPath: () => '/fake/borrow-manifest.json' },
		sampler: { snapshot: async () => ({ diff: { ok: true, anomalies: [] }, samples: [], sampledAt: 1, watermarks: {} }) },
	}
	return { runtime, counts, state, kill: () => { alive = false } }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clock = { now: () => Date.now() }
const trace = () => {}

// ---- A: unexpected exit → backoff (1s) → restart on a later tick; then success resets the loop
{
	const { runtime, counts, kill } = makeRuntime()
	const kernel = createKernel({ runtime, clock, trace })
	assert.equal((await kernel.install('probe')).ok, true)
	assert.equal((await kernel.start('probe')).ok, true)
	assert.equal(counts.launch, 1)
	kill()
	await sleep(2500) // first tick notices the dead pid and arms recoverAt = now + 1000
	assert.equal(counts.launch, 1, 'no immediate restart inside the backoff window')
	await sleep(3400) // next tick(s) after the 1 s deadline
	assert.equal(counts.launch, 2, 'crash → backoff → start(crash-recovery) relaunched')
	assert.ok(kernel.getIdePid() > 0, 'new pid is tracked')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 crash recovery wiring: unexpected exit → 1s backoff → relaunch (launch 1→2, new pid tracked)')
}

// ---- B: expected exit (noteExpectedExit) → no restart
{
	const { runtime, counts, kill } = makeRuntime()
	const kernel = createKernel({ runtime, clock, trace })
	await kernel.install('probe'); await kernel.start('probe')
	kernel.noteExpectedExit?.()
	kill()
	await sleep(3200)
	assert.equal(counts.launch, 1, 'expected exit is not restarted')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 crash recovery wiring: expected exit (noteExpectedExit) → no relaunch')
}