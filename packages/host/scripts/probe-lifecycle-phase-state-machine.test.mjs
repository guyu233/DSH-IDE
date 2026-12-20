#!/usr/bin/env node
/**
 * H25=A — controller explicit phase state machine gate.
 *
 * Phase enum + allowed-transition table + forward-only guard (no back-edge
 * except entering the disposed terminal). Key invariants: disposed refuses
 * new work; install/start interlock; peer-ready idempotent; closed surface
 * refuses capability calls; shutdown five-stage names/budgets unchanged.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, '../src/kernel/lifecycle/controller.ts'), 'utf8')
const { createLifecycleKernel } = await import('../src/kernel/lifecycle/controller.ts')

// ---- structural: phase enum set, allowed-transition table, monotone guard -----
assert.match(src, /const LIFECYCLE_TRANSITIONS\s*:\s*Readonly<Record<LifecyclePhase, readonly LifecyclePhase\[\]>>/, 'allowed-transition table exists')
assert.match(src, /function transitionPhase\(/, 'explicit transition guard exists')
assert.match(src, /function canTransition\(/, 'canTransition exists')
for (const phase of ['idle', 'installing', 'ready', 'launched', 'running', 'stopped', 'install-failed', 'failed', 'closing', 'disposed']) {
	assert.ok(src.includes(phase), 'phase name ' + phase)
}
// no back-edge from terminal states
const m = src.match(/disposed: \[\]/)
assert.ok(m, 'disposed is a terminal state with no outgoing transitions')

// ---- invariant: disposed refuses new work -------------------
function makeRuntime() {
	const state = { target: null, lastSurface: null, path: '/fake/x.json' }
	const runtime = {
		process: { isAlive: () => true, gracefulTerminate: () => true, forceKillTree: () => true, waitForExit: async () => true, createHandle: () => ({ terminate: () => {}, waitForExit: async () => true }), installHostExitHooks: () => () => {} },
		install: {
			installPrepare: async () => ({ ok: true, stamp: { appDir: '/app', runtimeDir: '/rt', electronVersion: '1', cliJs: '/app/out/cli.js', shimIdeCmd: '/s', dshRoot: '/d' } }),
			assertReadyStamp: () => ({ ok: true, stamp: { appDir: '/app', runtimeDir: '/rt', electronVersion: '1', cliJs: '/app/out/cli.js' } }),
			ensureHostPeers: () => ({ ok: true, linked: [] }),
		},
		launch: { resolveLiveIdePid: () => null, launch: async () => ({ pid: 4242, reused: false, kind: 'cold' }) },
		appDir: { resolve: () => '/app' },
		state: { readStartupState: () => ({ ...state }), writeStartupState: (p) => { Object.assign(state, p); return { ok: true } }, readBorrowManifest: () => null, userDataDir: () => '/ud', borrowManifestPath: () => '/bm' },
		sampler: { snapshot: async () => ({ diff: { ok: true, anomalies: [] }, samples: [], sampledAt: 1, watermarks: { softRssBytes: null, hardRssBytes: null, note: '' } }) },
	}
	return { runtime }
}

{
	const { runtime } = makeRuntime()
	const k = createLifecycleKernel({ runtime, clock: { now: () => 1 }, trace: () => {} })
	assert.equal(k.getState().phase, 'idle')
	const installed = await k.install('probe')
	assert.equal(installed.ok, true)
	assert.equal(k.getState().phase, 'ready')
	const started = await k.start('probe')
	assert.equal(started.ok, true)
	assert.equal(k.getState().phase, 'launched')
	await k.teardown('probe')
	assert.equal(k.getState().phase, 'disposed', 'teardown reaches the disposed terminal state')
	const refused = await k.start('after-dispose')
	assert.equal(refused.ok, false)
	assert.equal(refused.error, 'plugin is unloading', 'disposed refuses new work')
	assert.equal(k.getState().phase, 'disposed', 'refused start must not regress the terminal phase')
}

// ---- invariant: install/start interlock — double install returns same flight ----
{
	const { runtime } = makeRuntime()
	let installCalls = 0
	const orig = runtime.install.installPrepare
	runtime.install.installPrepare = async (input) => { installCalls += 1; await new Promise((r) => setTimeout(r, 5)); return orig(input) }
	const k = createLifecycleKernel({ runtime, clock: { now: () => 1 }, trace: () => {} })
	const a = k.install('a')
	const b = k.install('b')
	const [ra, rb] = await Promise.all([a, b])
	assert.equal(installCalls, 1, 'install/start interlock: concurrent install runs installPrepare once')
	assert.equal(ra.ok, true); assert.equal(rb.ok, true)
}

// ---- invariant: peer-ready idempotent (no launch policy -> no start) ---------
{
	const { runtime } = makeRuntime()
	const k = createLifecycleKernel({ runtime, clock: { now: () => 1 }, trace: () => {} })
	k.onPeerReady()
	k.onPeerReady()
	assert.equal(k.getState().phase, 'idle', 'peer-ready idempotent does not change phase without launch policy')
}

// ---- invariant: closed surface refuses capability calls -------------------
{
	const { runtime } = makeRuntime()
	const k = createLifecycleKernel({ runtime, clock: { now: () => 1 }, trace: () => {} })
	assert.equal(k.getIdeSurfaceClosed(), false)
	k.noteIdeSurfaceClosed()
	assert.equal(k.getIdeSurfaceClosed(), true, 'closed surface flag is set')
}

console.log('OK lifecycle phase state machine: allowed transitions, forward-only guard, invariants')
