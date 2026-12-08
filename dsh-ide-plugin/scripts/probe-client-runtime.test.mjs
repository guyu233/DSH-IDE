#!/usr/bin/env node
/**
 * Client-half smoke gate: evaluate catalog/client.js in a browser-like sandbox,
 * run its module factory with only the baseline `react` / `react-dom` require
 * table, and apply it once with a minimal Host context.
 *
 * This catches the class of failure where the bundle `require()`s a package
 * subpath the browser module table never registers (the client half then dies
 * before any menu registration).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'catalog', 'client.js'), 'utf8')

let registration
const sandbox = {
	window: {
		__ModuleLoader__: { load(value) { registration = value } },
		dispatchEvent() {},
		addEventListener() {},
		removeEventListener() {},
	},
	document: {
		querySelector() { return null },
		createElement() { return { style: {}, appendChild() {}, addEventListener() {} } },
		body: { appendChild() {} },
	},
	console,
	setTimeout,
	clearTimeout,
	AbortController,
	fetch: async () => { throw new Error('fetch must not run during apply') },
	HTMLElement: class {},
	InputEvent: class {},
	Node: class {},
	CustomEvent: class {},
	Element: class {},
}
sandbox.globalThis = sandbox
assert.match(source, /^\(\(\) => \{/, 'client.js must IIFE-wrap top-level bindings (avoids combo const NS clash)')

vm.runInNewContext(source, sandbox, { filename: 'catalog/client.js' })

assert.ok(registration, 'window.__ModuleLoader__.load must run')
assert.equal(registration.id, 'dsh-ide')
assert.equal(typeof registration.factory, 'function')

// Combo / double-eval in one realm must not throw Identifier 'NS' has already been declared.
assert.doesNotThrow(() => vm.runInNewContext(source + '\n' + source, {
	window: { __ModuleLoader__: { load() {} }, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} },
	document: sandbox.document,
	console,
	setTimeout,
	clearTimeout,
	AbortController,
	fetch: sandbox.fetch,
	HTMLElement: sandbox.HTMLElement,
	InputEvent: sandbox.InputEvent,
	Node: sandbox.Node,
	CustomEvent: sandbox.CustomEvent,
	Element: sandbox.Element,
	globalThis: undefined,
}, { filename: 'catalog/client.js#twice' }))

const React = {
	createElement() { return {} },
	useState() { return [false, () => {}] },
	useEffect() {},
	useRef() { return { current: null } },
	useCallback(fn) { return fn },
}
const requireStub = (id) => {
	if (id === 'react') return React
	if (id === 'react-dom') return { createPortal() { return {} } }
	throw new Error(`client bundle required an unregistered module: ${id}`)
}

const plugin = registration.factory(requireStub)
assert.equal(typeof plugin.apply, 'function')
assert.equal(plugin.inject.join(','), 'slots,locale,contextMenus,sessions,workspaces')

const disposers = []
const menuRegistrations = []
const ctx = {
	effect(factory) {
		const dispose = factory()
		if (typeof dispose === 'function') disposers.push(dispose)
		return dispose
	},
	inject() {},
	locale: {
		register() { return () => {} },
		bind() { return (key) => key },
	},
	contextMenus: {
		register(input) {
			menuRegistrations.push(input)
			return () => {}
		},
		notify() {},
	},
	slots: {
		inject(_name, callback) { callback(); return () => {} },
		register() { return () => {} },
		entriesOfSlot() { return [] },
		subscribe() { return () => {} },
	},
	sessions: {
		list: {
			getSnapshot: () => ({
				byId: { 'session-1': { cwd: 'D:\\work' } },
				projectionsBySession: {},
			}),
		},
	},
	workspaces: { list: { getSnapshot: () => [] }, create: async () => ({}) },
}
plugin.apply(ctx)
assert.equal(typeof sandbox.window.__DSH_IDE__, 'object')
assert.equal(typeof sandbox.window.__DSH_IDE__.compose, 'function')
const sessionMenu = menuRegistrations.find((entry) => entry.target === 'session')
assert.ok(sessionMenu, 'session context menu must register')
const rows = sessionMenu.resolve({ sessionId: 'session-1' })
assert.equal(rows.length, 1, 'a session with a directory must show the Editor row')
assert.equal(typeof rows[0].run, 'function')
sandbox.window.__DSH_IDE_CANVAS__ = {}
assert.equal(sessionMenu.resolve({ sessionId: 'session-1' }).length, 0, 'IDE-embedded hides Editor row')
delete sandbox.window.__DSH_IDE_CANVAS__
for (const dispose of disposers.splice(0)) dispose()

console.log('OK client bundle factory/application (baseline requires only)')
