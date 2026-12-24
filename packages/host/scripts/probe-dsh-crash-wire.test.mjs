#!/usr/bin/env node
/**
 * AO-17 P1 crash-recovery wiring probe (fake RuntimePort + fake clock + real timers, short waits).
 *
 * Drives the wired controller.watchIdeExit(): unexpected exit → dshCrashLoopStep → recoverAt → start('crash-recovery')
 * on a later 2 s tick; expected exit → old surface-closed path, no restart. Batch 13 adds the loop ceiling (C) and failed-relaunch retry (D); batch 14 adds stale-flag expiry (E) and alive-window reset (F, fake clock offset); batch 15 adds desktop-surface recording on give-up (C/D assertions) and quit-during-backoff cancel (G). Uses a fake process table and fake clock
 * so no Electron is involved. Real intervals are used (2 s); the full probe takes about 2 minutes.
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
			launch: async (input) => { counts.launch += 1; if (opts.failFrom && counts.launch >= opts.failFrom) throw new Error('spawn failed (simulated)'); pid = 7000 + counts.launch; alive = true; input.trackIde(pid); if (opts.onLaunch) opts.onLaunch(counts.launch); return { pid, reused: false, kind: 'cold', userDataDir: '/fake/userdata', borrow: { runtimeDir: '/fake/rt' } } },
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

// ---- C (batch 13): crash-loop ceiling survives crash-recovery relaunches; delays keep growing 1s→2s→4s→8s
// A relaunched IDE that dies again within the quiet window is another crash in the same incident: after 5 crashes no 6th launch.
{
	const lines = []
	const opts = {}
	const { runtime, counts, kill, state } = makeRuntime(opts)
	opts.onLaunch = () => { setTimeout(() => kill(), 120) }
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() }, trace: (m) => lines.push(String(m)) })
	await kernel.install('probe'); await kernel.start('probe')
	assert.equal(counts.launch, 1)
	await sleep(27000)
	assert.equal(counts.launch, 5, 'initial launch + 4 recoveries; the 5th crash hits the loop limit')
	assert.ok(lines.some((l) => l.includes('restart in 1000ms (consecutive=1)')), 'first crash backoff 1s')
	assert.ok(lines.some((l) => l.includes('restart in 2000ms (consecutive=2)')), 'second crash after a relaunch is counted (consecutive=2, not reset to 1)')
	assert.ok(lines.some((l) => l.includes('restart in 4000ms (consecutive=3)')), 'third crash backoff 4s')
	assert.ok(lines.some((l) => l.includes('restart in 8000ms (consecutive=4)')), 'fourth crash backoff 8s')
	assert.ok(lines.some((l) => l.includes('crash loop limit reached (5)')), 'fifth crash refuses restart')
	assert.equal(state.lastSurface, 'desktop', 'giving up records the Desktop surface as last in use (batch 15)')
	assert.equal(counts.stateWrite, 1, 'one state write for the whole crash loop; intermediate crash ticks do not write')
	assert.ok(lines.some((l) => l.includes('ide crash recovery stopped')), 'stop is traced')
	await sleep(3600)
	assert.equal(counts.launch, 5, 'no further relaunch after the limit')
	assert.equal(counts.stateWrite, 1, 'no further writes after the watcher stopped')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 batch13 crash loop: relaunches do not reset the counter → 1s/2s/4s/8s backoff, stops at 5 crashes (launches=5)')
}

// ---- D (batch 13): a failed crash-recovery start (spawn error) is counted and retried on the next backoff instead of stalling with pid=null
{
	const lines = []
	const opts = { failFrom: 2 }
	const { runtime, counts, kill, state } = makeRuntime(opts)
	opts.onLaunch = () => { setTimeout(() => kill(), 150) }
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() }, trace: (m) => lines.push(String(m)) })
	await kernel.install('probe'); await kernel.start('probe')
	await sleep(9000)
	assert.ok(counts.launch >= 3, 'after a failed recovery start the watcher keeps retrying (not stuck at 2 launches)')
	assert.ok(lines.some((l) => l.includes('restart failed')), 'failure was surfaced in the trace')
	assert.ok(lines.some((l) => l.includes('retry in 2000ms after failed start (consecutive=2)')), 'failed start counted as second crash → 2s backoff')
	await sleep(13000)
	assert.equal(counts.launch, 5, 'consecutive failures end at the loop limit')
	assert.ok(lines.some((l) => l.includes('giving up after failed start (consecutive=5)')), 'refused after 5 failures')
	assert.equal(state.lastSurface, 'desktop', 'giving up after failed relaunches records the Desktop surface (batch 15)')
	assert.equal(counts.stateWrite, 1, 'exactly one state write on give-up')
	await sleep(2500)
	assert.equal(counts.launch, 5, 'no retry after giving up')
	assert.equal(counts.stateWrite, 1, 'no further writes after the watcher stopped')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 batch13 crash loop: failed recovery start is counted (2s backoff) and retried up to the limit; no silent stall')
}

// ---- E (batch 14): a stale expected-exit flag expires while the process is still alive, so a later real crash is recovered
{
	const lines = []
	const offset = { ms: 0 }
	const { runtime, counts, kill } = makeRuntime()
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() + offset.ms }, trace: (m) => lines.push(String(m)) })
	await kernel.install('probe'); await kernel.start('probe')
	kernel.noteExpectedExit?.()
	offset.ms += 61_000 // the IDE keeps running past the quiet window (cancelled quit)
	await sleep(2300) // one 2 s tick in the alive branch
	assert.ok(lines.some((l) => l.includes('ide expected exit flag expired')), 'stale expected-exit flag expires while the IDE is still alive')
	kill()
	await sleep(2500 + 3400)
	assert.equal(counts.launch, 2, 'after the flag expired a real crash is recovered again (launch 1→2)')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 batch14: stale expected-exit flag expires after the quiet window while alive → later crash is recovered')
}

// ---- F (batch 14): the crash loop is cleared only after the relaunched IDE stays alive for CRASH_WINDOW_MS; a much later crash is fresh
{
	const lines = []
	const offset = { ms: 0 }
	const { runtime, counts, kill } = makeRuntime()
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() + offset.ms }, trace: (m) => lines.push(String(m)) })
	await kernel.install('probe'); await kernel.start('probe')
	kill() // first crash
	await sleep(2500 + 3400)
	assert.equal(counts.launch, 2, 'first crash recovered (launch 2)')
	assert.ok(lines.some((l) => l.includes('restart in 1000ms (consecutive=1)')), 'first crash backed off 1 s')
	offset.ms += 61_000 // the relaunched process stays alive past CRASH_WINDOW_MS
	await sleep(2300) // a tick in the alive branch clears the crash loop
	kill() // a much later, fresh crash
	await sleep(2500)
	const oneSec = lines.filter((l) => l.includes('restart in 1000ms (consecutive=1)')).length
	assert.ok(oneSec >= 2, 'after staying alive 60 s the next crash starts again at consecutive=1 (loop was reset)')
	assert.ok(!lines.some((l) => l.includes('consecutive=2')), 'no stale count carried across the quiet window')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 batch14: crash loop resets only after the relaunched IDE stayed alive 60 s → next crash is consecutive=1 again')
}

// ---- G (batch 15): an explicit quit arriving during the backoff window cancels the pending restart (no relaunch, desktop recorded)
{
	const lines = []
	const { runtime, counts, kill, state } = makeRuntime()
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() }, trace: (m) => lines.push(String(m)) })
	await kernel.install('probe'); await kernel.start('probe')
	kill()
	await sleep(2300) // first tick saw the dead pid and armed recoverAt = now + 1000
	assert.equal(counts.launch, 1, 'still inside the backoff window')
	kernel.noteExpectedExit?.()
	await sleep(3200) // a tick past the deadline must cancel instead of relaunching
	assert.equal(counts.launch, 1, 'expected exit noted during backoff → no relaunch')
	assert.ok(lines.some((l) => l.includes('ide crash recovery cancelled: expected exit noted during backoff')), 'cancellation is traced')
	assert.equal(state.lastSurface, 'desktop', 'cancelled recovery records the Desktop surface')
	assert.equal(counts.stateWrite, 2, 'two state writes: the immediate persist on noteExpectedExit (batch 28) and the cancellation record')
	await kernel.teardown('probe')
	console.log('OK ao17-p1 batch15: expected exit during backoff cancels recovery (no relaunch, lastSurface=desktop)')
}

// ---- H (batch 28): noteExpectedExit persists lastSurface=desktop immediately; a Host unload inside the watcher window must not flip it back to ide; startupWindow:last then does not relaunch the IDE
{
	const lines = []
	const { runtime, counts, state } = makeRuntime()
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() }, trace: (m) => lines.push(String(m)) })
	await kernel.install('probe'); await kernel.start('probe')
	assert.equal(counts.stateWrite, 0, 'no state write before any exit note')
	// explicit quit arrives while the pid is still tracked and the watcher has not ticked yet
	kernel.noteExpectedExit?.()
	assert.equal(state.lastSurface, 'desktop', 'noteExpectedExit persists lastSurface=desktop immediately (no tick wait)')
	assert.equal(counts.stateWrite, 1, 'exactly one state write from noteExpectedExit')
	assert.ok(lines.some((l) => l.includes('ide expected exit noted; lastSurface=desktop ok=true')), 'persist outcome is traced')
	// Host unload inside the 2 s watcher window: teardown must keep desktop (not overwrite with ide because the pid is tracked)
	await kernel.teardown('probe')
	assert.equal(state.lastSurface, 'desktop', 'teardown after an expected-exit note keeps lastSurface=desktop')
	const launchBefore = counts.launch
	assert.equal(launchBefore, 1, 'no relaunch after the explicit exit')
	console.log('OK ao17-p2 batch28 explicit-exit persistence: noteExpectedExit writes lastSurface=desktop at once (1 write, traced); teardown in the same window keeps desktop')
}

// ---- I (batch 28): the persisted record is what startupWindow:last reads — desktop does not relaunch, and a stale flag expiry restores ide
{
	const lines = []
	const offset = { ms: 0 }
	const { runtime, counts, state, kill } = makeRuntime()
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() + offset.ms }, trace: (m) => lines.push(String(m)) })
	// startupWindow:last policy view after an explicit exit → launchIde false, so onPeerReady launches nothing
	await kernel.install('probe'); await kernel.start('probe')
	kernel.noteExpectedExit?.()
	state.target = 'last'
	const startup = kernel.getStartup()
	assert.equal(startup.launchIde, false, 'startupWindow:last after an explicit exit does not ask for the IDE: ' + JSON.stringify(startup))
	assert.equal(startup.lastSurface, 'desktop')
	// a real crash is still possible after a cancelled quit: the flag expires while the process is alive and ide is restored
	const writesBefore = counts.stateWrite
	offset.ms += 61_000
	await sleep(2300)
	assert.ok(lines.some((l) => l.includes('ide expected exit flag expired (process still alive); lastSurface=ide ok=true')), 'stale flag expiry restores lastSurface=ide')
	assert.equal(state.lastSurface, 'ide', 'after the implicit quit was cancelled the last surface is ide again')
	assert.equal(counts.stateWrite, writesBefore + 1, 'one restoring write on expiry')
	assert.equal(counts.launch, 1, 'no relaunch while the IDE is alive')
	kill()
	await sleep(2500 + 3400)
	assert.equal(counts.launch, 2, 'a real crash after expiry is recovered again (launch 1→2)')
	await kernel.teardown('probe')
	console.log('OK ao17-p2 batch28 explicit-exit persistence: startupWindow:last after explicit exit → launchIde false; stale flag expiry restores ide and a later real crash is still recovered')
}
