#!/usr/bin/env node
/**
 * Auto-context registrations must be owned by the inject scope.
 *
 * `ctx.inject(deps, cb)` re-runs `cb` whenever the injected service comes back
 * (the same rule probe-inject-scope pins for peer/attach). A systemPrompt
 * context or a tools listener registered on the plugin's outer context inside
 * that callback is never disposed by the re-run, so one service flap stacks a
 * second prompt block and second pre/post-execute hooks.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installIdeAutoContext } from '../src/adapters/dsh-channel/auto-context.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'src/adapters/dsh-channel/auto-context.ts'), 'utf8')

assert.match(
	source,
	/injected\.effect\(\(\) => systemPrompt\.context\(/,
	'systemPrompt context must be an inject-scope effect',
)
assert.match(
	source,
	/const ownHook = \(event, listener\) => injected\.effect\(/,
	'tool hooks must be owned by the inject scope',
)
assert.doesNotMatch(
	source,
	/disposers\.push\(injected\.on\(/,
	'no tool listener may be pushed onto the outer disposer list',
)

// ---- runtime: re-injection must replace, not stack ----------------------
const contexts = []
const hooks = []

function makeInjectedScope() {
	const owned = []
	const remove = (list, entry) => {
		const index = list.indexOf(entry)
		if (index >= 0) list.splice(index, 1)
	}
	const scope = {
		systemPrompt: {
			context(descriptor) {
				contexts.push(descriptor)
				const dispose = () => remove(contexts, descriptor)
				owned.push(dispose)
				return dispose
			},
		},
		on(event, listener) {
			const entry = { event, listener }
			hooks.push(entry)
			const dispose = () => remove(hooks, entry)
			owned.push(dispose)
			return dispose
		},
		effect(factory) {
			const dispose = factory()
			if (typeof dispose === 'function') owned.push(dispose)
			return dispose
		},
		dispose() {
			for (const dispose of owned.splice(0).reverse()) dispose()
		},
	}
	return scope
}

const injectedByDep = new Map()
const outerDisposers = []
const ctx = {
	effect(factory) {
		const dispose = factory()
		if (typeof dispose === 'function') outerDisposers.push(dispose)
		return dispose
	},
	inject(deps, callback) {
		injectedByDep.set(deps.join(','), callback)
	},
}

let askCount = 0
/** @type {Array<(event: { kind: string }) => void>} */
const notifyListeners = []
/** @type {Array<(live: boolean) => void>} */
const presenceListeners = []
const inbox = {
	ask: async () => {
		askCount += 1
		return null
	},
	subscribePresence: (listener) => {
		presenceListeners.push(listener)
		return () => {
			const index = presenceListeners.indexOf(listener)
			if (index >= 0) presenceListeners.splice(index, 1)
		}
	},
	subscribeNotify: (listener) => {
		notifyListeners.push(listener)
		return () => {
			const index = notifyListeners.indexOf(listener)
			if (index >= 0) notifyListeners.splice(index, 1)
		}
	},
}
const disposeAutoContext = installIdeAutoContext(ctx, inbox, () => {})

const promptCallback = injectedByDep.get('systemPrompt')
const toolsCallback = injectedByDep.get('tools')
assert.equal(typeof promptCallback, 'function', 'auto-context must inject systemPrompt')
assert.equal(typeof toolsCallback, 'function', 'auto-context must inject tools')

const firstPrompt = makeInjectedScope()
const firstTools = makeInjectedScope()
promptCallback(firstPrompt)
toolsCallback(firstTools)
assert.equal(contexts.length, 1, 'first injection registers one prompt context')
assert.deepEqual(hooks.map((row) => row.event), ['tools/pre-execute', 'tools/post-execute'])

// No IDE long-poll: post-edit format/diagnostics would each pay the no-taker
// grace. The hook must record the path and return without asking.
const postHook = hooks.find((row) => row.event === 'tools/post-execute')
const decision = await postHook.listener(
	{ name: 'write', arguments: { path: 'a.ts' } },
	{ content: [] },
	async () => ({ kind: 'accept' }),
)
assert.equal(askCount, 0, 'no IDE presence must skip format/diagnostics asks')
assert.deepEqual(decision, { kind: 'accept' }, 'accepted decision must pass through untouched')

// Dirty notify: with no IDE presence a burst must stay a no-op (no ask, no
// timer); once presence is live the same notify must trigger exactly one ask.
assert.equal(notifyListeners.length, 1, 'auto-context registers one dirty listener')
for (let i = 0; i < 5; i += 1) notifyListeners[0]({ kind: 'ide.context.dirty' })
assert.equal(askCount, 0, 'dirty notify with no IDE presence must not ask')
assert.deepEqual(presenceListeners.length, 1, 'presence subscription stays inject-owned')

// Cordis disposes the previous inject scope before re-running the callback.
firstPrompt.dispose()
firstTools.dispose()
const secondPrompt = makeInjectedScope()
const secondTools = makeInjectedScope()
promptCallback(secondPrompt)
toolsCallback(secondTools)

assert.equal(contexts.length, 1, 're-injection must not stack a second prompt context')
assert.equal(hooks.length, 2, 're-injection must not stack duplicate tool hooks')

// Cordis disposes the child inject scopes when the plugin scope unloads; the
// outer disposer only stops the plugin-owned timer/subscriptions.
disposeAutoContext()
secondPrompt.dispose()
secondTools.dispose()
assert.equal(contexts.length, 0, 'plugin unload removes the prompt context')
assert.equal(hooks.length, 0, 'plugin unload removes the tool hooks')
for (const dispose of outerDisposers.splice(0).reverse()) dispose()

console.log('OK auto-context scope: prompt + tool hooks are inject-owned and replace on re-injection')
