#!/usr/bin/env node
/**
 * Debugger-style repro of the Host-fatal L4 enable crash.
 *
 * Cordis rule under test: after `inject(['tools'])` opens a fiber, any async gap
 * (await / .then) ends that fiber — reading `ctx.tools` then throws
 * `cannot get property "tools" without inject`.
 *
 * Broken path (installed profile): registerIdeTools(ctx) after import().then +
 * queueMicrotask(throw) → process uncaughtException → Host exit → renderer
 * `Failed to fetch` / "连不上后端".
 *
 * Fixed path: capture tools sync on injected ctx; on load failure dispose scope
 * (plugin enable fails) — never uncaught throw.
 *
 * Run with: node --trace-uncaught scripts/probe-l4-inject-crash.test.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// Read-only view of the real profile (the probe runner isolates DSH_HOME).
const realHome = process.env.DSH_PROBE_REAL_HOME ?? process.env.DSH_HOME ?? join(homedir(), '.dsh')
const installedAttach = join(realHome, 'profiles', 'desktop', 'node_modules', 'dsh-ide', 'agent', 'attach.mjs')
const sourceAttach = join(root, 'src', 'adapters', 'dsh-channel', 'agent-attach.ts')

/** Minimal Cordis-shaped inject: sync fiber only. */
function createFakeInjectCtx() {
	const tools = {
		register() {
			return () => {}
		},
	}
	const scope = {
		disposed: false,
		dispose() {
			this.disposed = true
		},
	}
	const ctx = {
		_fiber: null,
		get tools() {
			if (this._fiber !== 'tools') {
				throw new Error('cannot get property "tools" without inject')
			}
			return tools
		},
		inject(deps, fn) {
			assert.deepEqual(deps, ['tools'])
			const prev = this._fiber
			this._fiber = 'tools'
			try {
				const injected = Object.create(this)
				Object.defineProperty(injected, 'tools', { get: () => tools })
				injected.scope = scope
				injected.effect = (factory) => factory()
				fn(injected)
			} finally {
				this._fiber = prev
			}
		},
		effect(factory) {
			return factory()
		},
	}
	return { ctx, tools, scope }
}

async function runBrokenPath() {
	const { ctx } = createFakeInjectCtx()
	let uncaught = null
	const onUncaught = (error) => {
		uncaught = error
	}
	process.once('uncaughtException', onUncaught)

	ctx.inject(['tools'], () => {
		ctx.effect(() => {
			const ready = Promise.resolve()
				.then(() => {
					// async gap: fiber closed — mirrors registerIdeTools(ctx, inbox)
					void ctx.tools
				})
				.catch((error) => {
					throw new Error(`dsh-ide: ide.* tools failed to load (${error.message})`, { cause: error })
				})
			ready.catch((error) => {
				queueMicrotask(() => {
					throw error
				})
			})
		})
	})

	await new Promise((r) => setTimeout(r, 30))
	process.off('uncaughtException', onUncaught)
	return uncaught
}

async function runFixedPath() {
	const { ctx, scope } = createFakeInjectCtx()
	let uncaught = null
	const onUncaught = (error) => {
		uncaught = error
	}
	process.once('uncaughtException', onUncaught)

	ctx.inject(['tools'], (injected) => {
		const tools = injected.tools
		injected.effect(() => {
			void Promise.resolve()
				.then(() => {
					assert.equal(typeof tools.register, 'function')
					return tools
				})
				.catch(() => {
					injected.scope.dispose()
				})
		})
	})

	await new Promise((r) => setTimeout(r, 30))
	process.off('uncaughtException', onUncaught)
	assert.equal(uncaught, null, 'fixed path must not raise uncaughtException')
	assert.equal(scope.disposed, false, 'happy path keeps scope')
	return true
}

async function runFixedFailClosed() {
	const { ctx, scope } = createFakeInjectCtx()
	let uncaught = null
	const onUncaught = (error) => {
		uncaught = error
	}
	process.once('uncaughtException', onUncaught)

	ctx.inject(['tools'], (injected) => {
		const tools = injected.tools
		injected.effect(() => {
			void Promise.reject(new Error('simulated tools.js import failure'))
				.then(() => tools)
				.catch(() => {
					injected.scope.dispose()
				})
		})
	})

	await new Promise((r) => setTimeout(r, 30))
	process.off('uncaughtException', onUncaught)
	assert.equal(uncaught, null, 'fail-closed must not kill Host')
	assert.equal(scope.disposed, true, 'fail-closed disposes plugin scope')
	return true
}

const broken = await runBrokenPath()
assert.ok(broken, 'broken path must produce uncaughtException (Host crash)')
assert.match(String(broken?.message ?? broken), /ide\.\* tools failed to load|without inject/)

await runFixedPath()
await runFixedFailClosed()

const source = readFileSync(sourceAttach, 'utf8')
const attachCode = source.replace(/\/\*[\s\S]*?\*\//g, '')
assert.match(attachCode, /inject\(\['tools'\]/, 'attach must open the tools inject fiber')
assert.match(attachCode, /registerIdeTools\(tools,\s*inbox,\s*api\)/, 'attach must mount the HOST-TOOL with captured injected.tools')
assert.doesNotMatch(attachCode, /registerIdeTools\(\s*ctx\s*,/, 'never pass live ctx after the inject fiber closes')
assert.doesNotMatch(attachCode, /await[^;]*\n[\s\S]{0,160}\bctx\.tools\b/, 'never read ctx.tools after an await')

let installedNote = 'installed attach not present'
try {
	const installed = readFileSync(installedAttach, 'utf8')
	const stillBroken = /registerIdeTools\(ctx,\s*inbox\)/.test(installed) && /\bqueueMicrotask\s*\(/.test(installed)
	installedNote = stillBroken
		? 'INSTALLED PROFILE STILL BROKEN — reinstall dbd69009… tgz'
		: 'installed profile matches sync-capture fix'
	if (stillBroken) {
		console.error(`WARN ${installedNote}`)
	}
} catch {
	/* optional */
}

console.log(`OK L4 inject crash repro: broken→uncaught Host kill; fixed→scope.dispose only; ${installedNote}`)
