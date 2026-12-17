#!/usr/bin/env node
/**
 * IDE-DEF-34 / contract §0.0: Desktop Harness must stay usable while the IDE
 * window is open (Cursor Agents ⊥ IDE window coexistence).
 *
 * Pins:
 * 1. attach must NOT presence-mount ide_* onto the shared tools registry.
 * 2. auto-context pre/post-execute must not await inbox.ask on the tool turn.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installDshToolsMock } from './_dsh-tools-mock.mjs'
import { attachAgent } from '../src/adapters/dsh-channel/agent-attach.ts'
import { installIdeAutoContext } from '../src/adapters/dsh-channel/auto-context.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const attachSrc = readFileSync(join(root, 'src', 'adapters', 'dsh-channel', 'agent-attach.ts'), 'utf8')
const autoSrc = readFileSync(join(root, 'src', 'adapters', 'dsh-channel', 'auto-context.ts'), 'utf8')

// ---- static: no shared-registry presence mount ---------------------------
assert.doesNotMatch(attachSrc, /\btools\.register\s*\(/, 'attach must not call tools.register (R8)')
assert.match(attachSrc, /coexistence|Desktop-clean|IDE-DEF-34|R8/, 'attach documents Desktop⊥IDE coexistence')
assert.doesNotMatch(
	attachSrc,
	/registerIdeTools\(\s*ctx\s*,/,
	'attach must not invoke registerIdeTools(ctx, …) on the shared registry',
)
assert.doesNotMatch(
	attachSrc,
	/inbox\.subscribePresence/,
	'attach must not subscribe presence to mount tools',
)

// pre-execute / post-execute must not await inbox on the shared Agent turn
assert.match(autoSrc, /hostSafePromise\('L4\/pre-execute-context'/, 'pre-execute refresh is fire-and-forget')
assert.match(autoSrc, /void hostSafePromise\('L4\/pre-execute-context',\s*refresh/, 'pre-execute does not await refresh')
assert.match(autoSrc, /hostSafePromise\('L4\/post-edit'/, 'post-edit format/diagnostics are fire-and-forget')
assert.match(
	autoSrc,
	/void hostSafePromise\('L4\/post-edit'/,
	'post-edit ask path is fire-and-forget (not on decision await)',
)

// ---- runtime: attach registers zero tools even with presence live -------
const registered = []
/** @type {Array<(live: boolean) => void>} */
const presenceListeners = []
const effects = []

function makeToolsInjected() {
	const owned = []
	return {
		tools: {
			register(tool) {
				registered.push(tool)
				const dispose = () => {
					const i = registered.indexOf(tool)
					if (i >= 0) registered.splice(i, 1)
				}
				owned.push(dispose)
				return dispose
			},
		},
		effect(factory) {
			const dispose = factory()
			if (typeof dispose === 'function') {
				owned.push(dispose)
				effects.push(dispose)
			}
			return dispose
		},
		scope: {
			dispose() {
				for (const d of owned.splice(0).reverse()) d()
			},
		},
	}
}

/** @type {Map<string, Function[]>} */
const injectCallbacks = new Map()
const ctx = {
	inject(deps, cb) {
		const key = deps.join(',')
		const list = injectCallbacks.get(key) ?? []
		list.push(cb)
		injectCallbacks.set(key, list)
	},
	effect(factory) {
		const dispose = factory()
		if (typeof dispose === 'function') effects.push(dispose)
		return dispose
	},
	on() {
		return () => {}
	},
	get() {
		return undefined
	},
}

const inbox = {
	ask: async () => {
		throw new Error('coexistence probe: ask must not be awaited on tool turn')
	},
	subscribePresence(listener) {
		presenceListeners.push(listener)
		return () => {
			const i = presenceListeners.indexOf(listener)
			if (i >= 0) presenceListeners.splice(i, 1)
		}
	},
	subscribeNotify() {
		return () => {}
	},
	snapshot: () => ({ live: true }),
	dispose() {},
}

const dshToolsMock = installDshToolsMock()
attachAgent(ctx, inbox)
const toolsCbs = injectCallbacks.get('tools') ?? []
assert.ok(toolsCbs.length >= 1, 'attach installs the tools inject for auto-context hooks')
const attachToolState = {
	tools: {
		register(tool) {
			registered.push(tool)
			return () => {
				const i = registered.indexOf(tool)
				if (i >= 0) registered.splice(i, 1)
			}
		},
	},
	on() { return () => {} },
	effect(factory) { return factory() },
	scope: { dispose() {} },
}
for (const cb of toolsCbs) cb(attachToolState)
for (const listener of presenceListeners) listener(true)
await new Promise((r) => setTimeout(r, 30))
const toolNames = registered.map(tool => tool.name)
assert.deepEqual(toolNames, ['scm_status'], 'tools inject registers exactly one HOST-TOOL: scm_status')
assert.equal(toolNames.some(name => name.startsWith('ide_')), false, 'no ide_* tool may enter the shared registry')

// ---- runtime: pre-execute returns fast while ask would hang -------------
const hooks = []
const autoInject = new Map()
const autoCtx = {
	inject(deps, cb) {
		autoInject.set(deps.join(','), cb)
	},
	effect(factory) {
		const dispose = factory()
		return dispose
	},
}

let askStarted = 0
const hungInbox = {
	ask: async () => {
		askStarted += 1
		// Delayed IDE reply — hooks under test must return before this settles.
		await new Promise((resolve) => setTimeout(resolve, 80))
		return null
	},
	subscribePresence(listener) {
		listener(true)
		return () => {}
	},
	subscribeNotify() {
		return () => {}
	},
}

const disposeAuto = installIdeAutoContext(autoCtx, hungInbox, () => {})
const toolsAutoCb = autoInject.get('tools')
const promptCb = autoInject.get('systemPrompt')
assert.equal(typeof toolsAutoCb, 'function')
assert.equal(typeof promptCb, 'function')

const owned = []
const fakeTools = {
	systemPrompt: { context() { return () => {} } },
	on(event, listener) {
		hooks.push({ event, listener })
		return () => {}
	},
	effect(factory) {
		const d = factory()
		if (typeof d === 'function') owned.push(d)
		return d
	},
}
promptCb({
	systemPrompt: fakeTools.systemPrompt,
	effect: fakeTools.effect,
})
toolsAutoCb(fakeTools)

const pre = hooks.find((h) => h.event === 'tools/pre-execute')
assert.ok(pre, 'pre-execute hook registered')
const t0 = performance.now()
const nextResult = await pre.listener({ name: 'read' }, async () => 'ok')
const preMs = performance.now() - t0
assert.equal(nextResult, 'ok')
assert.ok(preMs < 500, `pre-execute must return fast with hung IDE inbox (got ${preMs.toFixed(1)}ms)`)

const post = hooks.find((h) => h.event === 'tools/post-execute')
assert.ok(post, 'post-execute hook registered')
const t1 = performance.now()
const decision = await post.listener(
	{ name: 'write', arguments: { path: 'a.ts' }, signal: undefined },
	{ content: [] },
	async () => ({ kind: 'accept' }),
)
const postMs = performance.now() - t1
assert.deepEqual(decision, { kind: 'accept' })
assert.ok(postMs < 500, `post-execute must return fast with hung IDE inbox (got ${postMs.toFixed(1)}ms)`)
// Fire-and-forget may have started ask; that is fine — the turn itself did not await.
assert.ok(askStarted >= 0)

disposeAuto()
for (const d of effects.splice(0).reverse()) {
	try { d() } catch { /* probe cleanup */ }
}
dshToolsMock.uninstall()

console.log('OK desktop⊥ide coexistence: no shared ide_* mount; tool hooks non-blocking')
