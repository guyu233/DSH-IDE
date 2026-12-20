#!/usr/bin/env node
/**
 * Client-half lifecycle: apply() then unload must leave no residue.
 *
 * probe-client-runtime executes the client bundle but its stubs hand back
 * no-op disposers and it asserts nothing after unloading, so a leaked menu
 * registration, window listener or launch timer cannot be seen. This probe
 * uses tracking stubs (real removers, tracked listeners / timers /
 * AbortControllers) and asserts the client withdraws everything it added.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'catalog', 'client.js'), 'utf8')

// ---- tracked browser surface -------------------------------------------
const listeners = new Map()
const activeTimers = new Set()
const controllers = []

class TrackedAbortController extends AbortController {
	constructor() {
		super()
		controllers.push(this)
	}
}

let registration
const sandbox = {
	window: {
		__ModuleLoader__: { load(value) { registration = value } },
		addEventListener(type, listener) {
			if (!listeners.has(type)) listeners.set(type, new Set())
			listeners.get(type).add(listener)
		},
		removeEventListener(type, listener) {
			listeners.get(type)?.delete(listener)
		},
		dispatchEvent() {},
	},
	document: {
		querySelector() { return null },
		createElement() { return { style: {}, appendChild() {}, addEventListener() {} } },
		body: { appendChild() {} },
		addEventListener() {},
		removeEventListener() {},
	},
	console,
	setTimeout(fn, ms) {
		const id = setTimeout(() => {
			activeTimers.delete(id)
			fn()
		}, ms)
		// Stage-6: the probe asserts the launch timer is armed, then finishes;
		// an unreferenced timer must not keep the probe process alive for 20 s.
		id.unref?.()
		activeTimers.add(id)
		return id
	},
	clearTimeout(id) {
		activeTimers.delete(id)
		clearTimeout(id)
	},
	AbortController: TrackedAbortController,
	// Never settles on its own; rejects when the client aborts it.
	fetch(_url, init) {
		return new Promise((_resolve, reject) => {
			init?.signal?.addEventListener('abort', () => {
				const error = new Error('aborted')
				error.name = 'AbortError'
				reject(error)
			})
		})
	},
	HTMLElement: class {},
	InputEvent: class {},
	Node: class {},
	CustomEvent: class {},
	Element: class {},
}
sandbox.globalThis = sandbox

vm.runInNewContext(source, sandbox, { filename: 'catalog/client.js' })
assert.ok(registration, 'client must register with __ModuleLoader__')

const React = {
	createElement() { return {} },
	useState() { return [false, () => {}] },
	useEffect() {},
	useRef() { return { current: null } },
	useCallback(fn) { return fn },
}
const plugin = registration.factory((id) => {
	if (id === 'react') return React
	if (id === 'react-dom') return { createPortal() { return {} } }
	throw new Error(`client bundle required an unregistered module: ${id}`)
})

// ---- tracking Host context ---------------------------------------------
const disposers = []
const menuRegistrations = []
const slotRegistrations = []
const dictionaries = []

const ctx = {
	effect(factory) {
		const dispose = factory()
		if (typeof dispose === 'function') disposers.push(dispose)
		return dispose
	},
	inject() {},
	locale: {
		register(dictionary) {
			dictionaries.push(dictionary)
			return () => {
				const i = dictionaries.indexOf(dictionary)
				if (i >= 0) dictionaries.splice(i, 1)
			}
		},
		bind() { return (key) => key },
		subscribe() { return () => {} },
	},
	contextMenus: {
		register(input) {
			menuRegistrations.push(input)
			return () => {
				const i = menuRegistrations.indexOf(input)
				if (i >= 0) menuRegistrations.splice(i, 1)
			}
		},
		notify() {},
	},
	slots: {
		inject(_name, callback) {
			const before = slotRegistrations.length
			callback()
			return () => {
				slotRegistrations.splice(before)
			}
		},
		register(descriptor) {
			slotRegistrations.push(descriptor)
			return () => {
				const i = slotRegistrations.indexOf(descriptor)
				if (i >= 0) slotRegistrations.splice(i, 1)
			}
		},
		entriesOfSlot() { return [] },
		subscribe() { return () => {} },
	},
	sessions: {
		list: {
			getSnapshot: () => ({ byId: { 'session-1': { cwd: 'D:\\work' } }, projectionsBySession: {} }),
			subscribe() { return () => {} },
		},
	},
	workspaces: {
		list: { getSnapshot: () => [], subscribe() { return () => {} } },
		create: async () => ({}),
	},
}

plugin.apply(ctx)

// ---- apply wired the surface -------------------------------------------
assert.equal(typeof sandbox.window.__DSH_IDE__, 'object', 'bridge installed')
assert.equal(menuRegistrations.length, 3, 'session + sessionHeader + workspace menus')
assert.ok(slotRegistrations.length >= 1, 'contextMenu.icon slot registered')
assert.ok(dictionaries.length >= 1, 'locale dictionaries registered')
assert.ok(listeners.get('dsh-ide:workspace')?.size === 1, 'workspace listener installed')

// ---- start a launch so a controller + timer are live --------------------
const sessionMenu = menuRegistrations.find((entry) => entry.target === 'session')
const rows = sessionMenu.resolve({ sessionId: 'session-1' })
assert.equal(rows.length, 1, 'Editor row resolves for a session with a directory')
void rows[0].run()
assert.equal(controllers.length, 1, 'launch created an AbortController')
assert.equal(controllers[0].signal.aborted, false, 'launch still pending')
assert.equal(activeTimers.size, 1, 'launch timeout armed')

// ---- unload: nothing may survive ---------------------------------------
for (const dispose of disposers.reverse()) {
	if (typeof dispose === 'function') dispose()
}
// let the aborted fetch reject so launchEditor's finally clears its timer
for (let i = 0; i < 5; i += 1) {
	await new Promise((resolve) => setTimeout(resolve, 5))
}

assert.equal(menuRegistrations.length, 0, 'no context menu may survive unload')
assert.equal(slotRegistrations.length, 0, 'no slot registration may survive unload')
assert.equal(dictionaries.length, 0, 'no locale dictionary may survive unload')
assert.equal(listeners.get('dsh-ide:workspace')?.size ?? 0, 0, 'workspace listener must be removed')
// Full Chip/compose bridge withdraws; G16 eager workspace face is restored so
// pushWorkspace can still bind folders[0] across Cordis remounts.
assert.equal(typeof sandbox.window.__DSH_IDE__?.compose, 'undefined', 'full Chip bridge must be withdrawn')
assert.equal(typeof sandbox.window.__DSH_IDE__?.setWorkspace, 'function', 'eager workspace face restored')
assert.equal(typeof sandbox.window.__DSH_IDE__?.focus, 'function', 'eager face satisfies getDshClientBridge')
assert.equal(controllers[0].signal.aborted, true, 'pending launch must be aborted')
assert.equal(activeTimers.size, 0, 'launch timeout must be cleared')

// The launch gate and its observers must be reset by installBridge()'s disposer.
// The module-level values are not exported, so prove the gate behaviorally: a
// fresh apply (the same shape Cordis uses on remount) must accept a new launch
// instead of reporting the first one as busy.
plugin.apply(ctx)
const retryMenu = menuRegistrations.find((entry) => entry.target === 'session')
assert.ok(retryMenu, 'second apply registers the session menu')
const retryRows = retryMenu.resolve({ sessionId: 'session-1' })
assert.equal(retryRows.length, 1, 'Editor row still resolves after remount')
void retryRows[0].run()
assert.equal(controllers.length, 2, 'second apply starts a fresh launch controller')
assert.equal(controllers[1].signal.aborted, false, 'second launch is not treated as busy residue')
assert.equal(activeTimers.size, 1, 'second launch arms a fresh timeout')

console.log('OK client lifecycle: apply wired 3 menus + slot + bridge, unload leaves eager workspace face only')
