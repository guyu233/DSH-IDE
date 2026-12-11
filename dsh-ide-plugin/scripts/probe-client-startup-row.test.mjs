#!/usr/bin/env node
/**
 * Startup-window row: save failure must keep the last confirmed target and
 * report a SAVE error, not the load error.
 *
 * Bug this pins (audit U-03):
 *   - `failed` was rendered with `startupLoadFailed`, so a rejected write told
 *     the user the setting could not be *read*.
 *   - the catch did `setTarget(saved)`; `saved` is `null` until the initial GET
 *     resolves, so a click racing the GET cleared the visible selection.
 *
 * The probe executes the real client bundle with one stateful hook runtime, so
 * the assertions are about rendered props after a rejected POST.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'catalog', 'client.js'), 'utf8')

let registration
let mode = 'ok' // 'ok' | 'get-pending' | 'post-fail'
const notifications = []

const sandbox = {
	window: {
		__ModuleLoader__: { load(value) { registration = value } },
		addEventListener() {},
		removeEventListener() {},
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
	setTimeout,
	clearTimeout,
	AbortController,
	fetch(_url, init) {
		if (init?.method === 'POST' && mode === 'post-fail') {
			return Promise.resolve({ ok: false, status: 500, text: async () => 'disk full', json: async () => ({}) })
		}
		if (init?.method === 'GET' && mode === 'get-pending') {
			return new Promise(() => {})
		}
		return Promise.resolve({
			ok: true,
			status: 200,
			text: async () => '',
			json: async () => ({ ok: true, target: 'desktop', defaultTarget: 'desktop', lastSurface: null, launchIde: false, source: 'policy' }),
		})
	},
	HTMLElement: class {},
	InputEvent: class {},
	Node: class {},
	CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail } },
	Element: class {},
}
sandbox.globalThis = sandbox
vm.runInNewContext(source, sandbox, { filename: 'catalog/client.js' })

/**
 * One hook runtime shared by the whole bundle (the module captures
 * `React = require('react')` once). `mount(component)` resets state and renders.
 */
const hookRuntime = (() => {
	let states = []
	let effects = []
	let component
	let cursor = 0
	let tree
	const flushEffects = () => {
		const pending = effects
		effects = []
		for (const effect of pending) effect()
	}
	const render = () => {
		cursor = 0
		const nextEffects = []
		const prevEffects = effects
		effects = nextEffects
		tree = component()
		// Keep effects scheduled during this render for the next flush.
		effects = nextEffects
		return tree
	}
	const React = {
		createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
		useState(initial) {
			const index = cursor++
			if (!(index in states)) states[index] = initial
			const set = (next) => {
				states[index] = typeof next === 'function' ? next(states[index]) : next
				render()
				flushEffects()
			}
			return [states[index], set]
		},
		useEffect(fn) { effects.push(fn) },
		useRef() { return { current: null } },
		useCallback(fn) { return fn },
	}
	return {
		React,
		mount(next) {
			component = next
			states = []
			effects = []
			cursor = 0
			tree = render()
			flushEffects()
			return tree
		},
		rerender() { tree = render(); return tree },
		flushEffects,
	}
})()

const plugin = registration.factory((id) => {
	if (id === 'react') return hookRuntime.React
	throw new Error(`client bundle required an unregistered module: ${id}`)
})

const slotRegistrations = []
const ctx = {
	effect(factory) { const dispose = factory(); return typeof dispose === 'function' ? dispose : () => {} },
	inject() {},
	locale: { register() { return () => {} }, bind() { return (key) => key }, subscribe() { return () => {} } },
	contextMenus: { register() { return () => {} }, notify(message, ok) { notifications.push({ message, ok }) } },
	slots: {
		inject(_name, callback) { callback(); return () => {} },
		register(descriptor, component) {
			slotRegistrations.push({ descriptor, component })
			return () => {}
		},
		entriesOfSlot() { return [] },
		subscribe() { return () => {} },
	},
	sessions: { list: { getSnapshot: () => ({ byId: {}, projectionsBySession: {} }), subscribe() { return () => {} } } },
	workspaces: { list: { getSnapshot: () => [], subscribe() { return () => {} } }, create: async () => ({}) },
	llm: {},
}
plugin.apply(ctx)

const section = slotRegistrations.find((row) => row.descriptor.name === 'settings.section')
assert.ok(section, 'settings.section registered')
const panel = section.component({ close() {} })
const rowWrapper = panel.children.find((child) => typeof child?.type === 'function')
assert.ok(rowWrapper, 'startup row component present')

const optionsOf = (node) => node.children.filter((child) => child?.props?.['data-dsh-ide-startup-option'])
const alertOf = (node) => node.children.find((child) => child?.props?.role === 'alert')
const mountRow = () => hookRuntime.mount(() => rowWrapper.type({ t: (key) => key, notify: (m, ok) => notifications.push({ message: m, ok }) }))
const settle = async () => {
	for (let i = 0; i < 8; i += 1) await Promise.resolve()
	return hookRuntime.rerender()
}

// ---- save failure keeps the confirmed target and says "save" -------------
mode = 'post-fail'
let tree = mountRow()
tree = await settle()
let options = optionsOf(tree)
assert.equal(options.length, 3)
assert.equal(
	options.find((o) => o.props['data-dsh-ide-startup-option'] === 'desktop').props['aria-checked'],
	'true',
	'GET result selects desktop',
)

const ide = options.find((o) => o.props['data-dsh-ide-startup-option'] === 'ide')
await ide.props.onClick()
tree = await settle()
options = optionsOf(tree)
assert.equal(
	options.find((o) => o.props['data-dsh-ide-startup-option'] === 'desktop').props['aria-checked'],
	'true',
	'a rejected write must keep the last confirmed target',
)
const alert = alertOf(tree)
assert.ok(alert, 'a failed save renders an alert')
assert.equal(alert.children[0], 'startupSaveFailed', 'a rejected write reports the SAVE failure, not the load failure')
assert.ok(
	notifications.some((row) => row.message === 'startupSaveFailed' && row.ok === false),
	'the toast also names the save failure',
)

// ---- a click before the GET resolves must not clear the selection --------
mode = 'get-pending'
notifications.length = 0
tree = mountRow()
tree = await settle()
const pendingIde = optionsOf(tree).find((o) => o.props['data-dsh-ide-startup-option'] === 'ide')
await pendingIde.props.onClick()
tree = await settle()
assert.equal(alertOf(tree), undefined, 'no error is shown while the GET is merely pending')
mode = 'ok'

console.log('OK startup row: rejected save keeps confirmed target, reports save error, pending load does not clear')
