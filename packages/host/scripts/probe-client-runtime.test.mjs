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
const busRequests = []
const busResult = (rpcId, result) => ({ type: 'server-response', rpcId, result })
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
		addEventListener() {},
		removeEventListener() {},
	},
	console,
	setTimeout,
	clearTimeout,
	AbortController,
	fetch: async (url, init) => {
		if (url !== '/dsh-ide/ide/bus' || init?.method !== 'POST') throw new Error('fetch must not run during apply')
		const envelope = JSON.parse(init.body)
		busRequests.push(envelope)
		if (envelope.method === 'dsh.ide.getEditorContext') {
			return { ok: true, status: 200, json: async () => busResult(envelope.rpcId, { ok: true, value: {
				status: 'ok',
				activeFile: 'D:/work/main.ts',
				cursor: { line: 10, column: 2 },
				openEditors: ['D:/work/main.ts'],
				folders: [{ name: 'work', path: 'D:/work' }],
			} }) }
		}
		return { ok: true, status: 200, json: async () => busResult(envelope.rpcId, { ok: false, error: { code: 'unknown-command', message: 'command not found: ' + envelope.method, details: { phase: 'dispatch', retryable: false, commandId: envelope.method } } }) }
	},
	HTMLElement: class {},
	InputEvent: class {},
	Node: class {},
	CustomEvent: class CustomEvent {
		constructor(type, init) { this.type = type; this.detail = init?.detail }
	},
	Element: class {},
}
sandbox.globalThis = sandbox
assert.match(source, /^\(\(\) => \{/, 'client.js must IIFE-wrap top-level bindings (avoids combo const NS clash)')

vm.runInNewContext(source, sandbox, { filename: 'catalog/client.js' })

assert.ok(registration, 'window.__ModuleLoader__.load must run')
assert.equal(registration.id, 'dsh-ide')
assert.equal(typeof registration.factory, 'function')
// G16: workspace face is eager — available before Cordis apply.
// workbench getDshClientBridge() also requires focus().
assert.equal(typeof sandbox.window.__DSH_IDE__?.setWorkspace, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__?.getWorkspace, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__?.focus, 'function')
assert.equal(sandbox.window.__DSH_IDE__.setWorkspace('D:/eager'), true)
assert.equal(sandbox.window.__DSH_IDE__.getWorkspace(), 'D:/eager')

// Combo / double-eval in one realm must not throw Identifier 'NS' has already been declared.
// The Host's combo builder joins section sources with ";\n" (client-modules
// buildComboScript), so the doubled-realm hazard is a top-level binding clash,
// not ASI across two concatenated files.
assert.doesNotThrow(() => vm.runInNewContext(source + '\n;\n' + source, {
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
// IDE-DEF-05 guards `llm`: it must stay a nested inject inside apply, because it
// is often unavailable at page boot and a missing top-level inject would keep the
// fiber from ever going ACTIVE. Service names below are allowed to grow; `llm`
// equality is the invariant that matters.
// `plugin.inject` is created inside the vm realm, so its Array prototype differs
// from this realm's; compare a copy through Array.from rather than deepEqual.
const topLevelInject = Array.from(plugin.inject)
assert.ok(!topLevelInject.includes('llm'), 'llm must not be top-level inject (IDE-DEF-05)')
assert.deepEqual(topLevelInject, ['slots', 'locale', 'contextMenus', 'sessions', 'workspaces', 'conversation', 'uiWorkspace', 'remote'], 'top-level inject surface changed')

const disposers = []
const menuRegistrations = []
const inserted = []
let openWorkspaceCalls = 0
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
				byId: { 'session-1': { cwd: 'D:\\work', retainedBy: { mainView: 1 } } },
				projectionsBySession: {},
			}),
		},
		binding() {
			return { sessionId: 'session-1', ctx: {} }
		},
		async create() { return 'session-2' },
	},
	workspaces: {
		list: {
			getSnapshot: () => ({
				items: [{ workspaceId: 'ws-1', path: 'D:/work', sessionIds: ['session-1'] }],
			}),
		},
		create: async () => ({}),
	},
	uiWorkspace: {
		async openWorkspace() { openWorkspaceCalls += 1 },
		openSession() {},
	},
	conversation: {
		input: {
			for() {
				return {
					canInsertReferences: () => true,
					addReferences(refs) { inserted.push(...refs); return true },
					insertQuote: () => true,
					state: { getSnapshot: () => ({ phase: 'plain' }) },
					focus() {},
				}
			},
		},
	},
	llm: {
		listProviders: () => [],
		stream: async function* () {},
	},
}
plugin.apply(ctx)
assert.equal(typeof sandbox.window.__DSH_IDE__, 'object')
assert.equal(typeof sandbox.window.__DSH_IDE__.compose, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.addReferences, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.addFileReference, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.attachSelection, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.insertQuote, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.canAttachReferences, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.ensureAttachReady, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.getEditorContext, 'function')
assert.equal(typeof sandbox.window.__DSH_IDE__.request, 'function', 'bridge bus main entry is exposed')
const editorContext = await sandbox.window.__DSH_IDE__.getEditorContext()
assert.equal(editorContext?.status, 'ok')
assert.equal(editorContext?.activeFile, 'D:/work/main.ts')
assert.equal(busRequests.length, 1, 'getEditorContext is one clientRequestSchema envelope on the bus')
assert.equal(busRequests[0].type, 'client-request')
assert.equal(busRequests[0].method, 'dsh.ide.getEditorContext')
assert.equal(typeof busRequests[0].rpcId, 'string')
assert.deepEqual(busRequests[0].payload, { args: [] })
const yes = await sandbox.window.__DSH_IDE__.hasCommand('workbench.action.browser.open')
assert.equal(yes, false, 'browser command exists in Workbench but the stub bus reports unknown-command')
const runResult = await sandbox.window.__DSH_IDE__.runCommand('dsh.openSettings')
assert.equal(runResult.ok, false)
assert.equal(runResult.error.code, 'unknown-command')
assert.equal(sandbox.window.__DSH_IDE__.canAttachReferences(), true)
assert.equal(await sandbox.window.__DSH_IDE__.ensureAttachReady({ timeoutMs: 200 }), true)
assert.equal(sandbox.window.__DSH_IDE__.setWorkspace('D:/work'), true)
assert.equal(sandbox.window.__DSH_IDE__.addFileReference({ path: 'package.json', kind: 'file', lineStart: 13, lineEnd: 17 }), true)
assert.equal(inserted.length, 1)
assert.match(inserted[0].ref, /^@D:\/work\/package\.json#L13-L17$/)
assert.equal(inserted[0].label, 'package.json (13-17)')
assert.equal(inserted[0].appearance, 'file')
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
