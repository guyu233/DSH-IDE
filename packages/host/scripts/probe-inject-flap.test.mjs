#!/usr/bin/env node
/**
 * WI-051: `['tools']` inject-scope flap must stay symmetric.
 *
 * Production evidence (`~/.dsh/dsh-ide-trace.log`, 2026-12-11 08:53:20–08:54:16Z):
 * `HOST-TOOL scm_status registered` appeared 7 times inside 55 s with **no**
 * `apply start` in between — the `tools` service re-injects without the plugin
 * re-applying. `probe-plugin-lifecycle` only covers apply→unload→apply→unload,
 * so this path had no guard.
 *
 * Cordis semantics under test: when an inject scope re-runs, the previous
 * generation's `effect` disposers run first. A registration that survives a
 * flap is a leak — the model would see duplicate `scm_status` tools.
 *
 * Also pins: a flap that lands while `loadApi()` is still pending must not
 * register at all (the `disposed` flag), and must not raise an unhandled
 * rejection.
 */
import assert from 'node:assert/strict'
import { attachAgent } from '../src/adapters/dsh-channel/agent-attach.ts'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Minimal Cordis-shaped ctx whose `inject` can be re-run (flap). */
function makeFlappableCtx() {
	const registered = []
	const disposers = []
	/** @type {Array<(injected: any) => void>} */
	const toolsCallbacks = []
	let unhandled = 0
	/** @type {string[]} */
	const reasons = []
	process.on('unhandledRejection', (reason) => {
		unhandled += 1
		reasons.push(String(reason?.message ?? reason).slice(0, 160))
	})

	const tools = {
		register(definition) {
			registered.push(definition)
			return () => {
				const i = registered.indexOf(definition)
				if (i >= 0) registered.splice(i, 1)
			}
		},
	}

	function makeInjected() {
		const own = []
		const scope = {
			dispose() { for (const d of own.splice(0).reverse()) d?.() },
		}
		const injected = {
			tools,
			scope,
			effect(factory) {
				const d = factory()
				own.push(d)
				disposers.push(d)
				return d
			},
			on() { return () => {} },
			get() { return undefined },
		}
		return injected
	}

	const ctx = {
		inject(deps, cb) {
			if (deps.join(',') === 'tools') {
				toolsCallbacks.push(cb)
				cb(makeInjected())          // Cordis runs the callback when the service is present
			} else {
				cb(makeInjected())
			}
		},
		effect(factory) {
			const d = factory()
			disposers.push(d)
			return d
		},
		on() { return () => {} },
		get() { return undefined },
	}

	/** Simulate a `tools` service flap: dispose this generation, then optionally re-run the cb. */
	function flap(reRun = true) {
		for (const d of disposers.splice(0).reverse()) { try { d?.() } catch { /* probe cleanup */ } }
		if (reRun) for (const cb of toolsCallbacks) cb(makeInjected())
	}

	return { ctx, registered, flap, unhandledCount: () => unhandled, reasons }
}

const inbox = {
	ask: async () => { throw new Error('probe: ask must not be reached') },
	subscribePresence: () => () => {},
	subscribeNotify: () => () => {},
	dispose() {},
}

const api = { defineTool: (d) => d }

// ---- A. three flaps => exactly one live registration -------------------
{
	const { ctx, registered, flap } = makeFlappableCtx()
	attachAgent(ctx, inbox, { toolsApi: async () => api })
	await sleep(20)
	assert.deepEqual(registered.map((t) => t.name), ['scm_status'], 'first generation registers exactly one HOST-TOOL')

	for (let i = 0; i < 3; i++) {
		flap()
		await sleep(20)
		assert.deepEqual(
			registered.map((t) => t.name),
			['scm_status'],
			`after flap #${i + 1} the registry must still hold exactly one scm_status (no leak)`,
		)
	}
	console.log('A ok: 3 flaps -> registered stays 1 (disposer symmetry holds)')
}

// ---- B. flap while loadApi() is pending => no registration at all -------
{
	const { ctx, registered, flap } = makeFlappableCtx()
	let resolveApi
	const slowApi = () => new Promise((r) => { resolveApi = r })
	attachAgent(ctx, inbox, { toolsApi: slowApi })
	flap(false)                  // dispose generation 1 while its api is still pending
	resolveApi(api)
	await sleep(30)
	assert.equal(registered.length, 0, 'a generation disposed before loadApi resolved must not register')
	console.log('B ok: dispose-before-load leaves 0 registrations')
}

// ---- C. no unhandled rejection across all of the above -----------------
{
	const { ctx, flap, unhandledCount, reasons } = makeFlappableCtx()
	attachAgent(ctx, inbox, {
		toolsApi: async () => { throw new Error('probe: simulated dsh-tools load failure') },
	})
	await sleep(20)
	flap()
	await sleep(20)
	assert.equal(unhandledCount(), 0, 'a failing loadApi must not raise an unhandled rejection; got: ' + JSON.stringify(reasons))
	console.log('C ok: load failure stays contained (no unhandledRejection)')
}

console.log('OK inject flap: registration symmetric across re-inject; pending load never registers; failures contained')
