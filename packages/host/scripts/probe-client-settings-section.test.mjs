#!/usr/bin/env node
/**
 * Settings section action: Cursor-style IDE settings handoff.
 *
 * - Desktop: clicking the DSH-IDE settings entry POSTs a launch with
 *   `openSettings: true` (Host passes --dsh-open-settings; IDE shows the tab).
 * - Inside DSH-IDE: the same entry runs `dsh.openSettings` through the bridge
 *   and must NOT relaunch the IDE.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'catalog', 'client.js'), 'utf8')

const requests = []
const commands = []
let registration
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
	fetch(url, init) {
		const body = init?.body ? JSON.parse(init.body) : {}
		requests.push({ url, method: init?.method ?? 'GET', body })
		if (url === '/dsh-ide/editor-ai' && (init?.method ?? 'GET') === 'GET') {
			return Promise.resolve({
				ok: true,
				status: 200,
				json: async () => ({ ok: true, tab: null, inlineEdit: null, kinds: ['tab', 'inlineEdit'] }),
				text: async () => '',
			})
		}
		if (url === '/dsh-ide/startup' && (init?.method ?? 'GET') === 'GET') {
			return Promise.resolve({
				ok: true,
				status: 200,
				json: async () => ({ ok: true, target: null }),
				text: async () => '',
			})
		}
		if (url === '/dsh-ide/ide/bus') {
			commands.push({ method: body?.method, args: body?.payload?.args })
			return Promise.resolve({
				ok: true,
				status: 200,
				json: async () => ({ type: 'server-response', rpcId: body?.rpcId, result: { ok: true, value: null } }),
				text: async () => '',
			})
		}
		return Promise.resolve({
			ok: true,
			status: 200,
			json: async () => ({ ok: true, ...(url === '/dsh-ide/startup' ? { target: body.target } : body) }),
			text: async () => '',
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
assert.ok(registration, 'client must register with __ModuleLoader__')

const React = {
	createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
	useState(initial) { return [initial, () => {}] },
	useEffect() {},
	useRef() { return { current: null } },
	useCallback(fn) { return fn },
}
const plugin = registration.factory((id) => {
	if (id === 'react') return React
	throw new Error(`client bundle required an unregistered module: ${id}`)
})

const slotRegistrations = []
const ctx = {
	effect(factory) { const dispose = factory(); return typeof dispose === 'function' ? dispose : () => {} },
	inject() {},
	locale: { register() { return () => {} }, bind() { return (key) => key }, subscribe() { return () => {} } },
	contextMenus: { register() { return () => {} }, notify() {} },
	slots: {
		inject(_name, callback) { callback(); return () => {} },
		register(descriptor, component) {
			slotRegistrations.push({ descriptor, component })
			return () => {
				const i = slotRegistrations.findIndex((row) => row.descriptor === descriptor)
				if (i >= 0) slotRegistrations.splice(i, 1)
			}
		},
		entriesOfSlot() { return [] },
		subscribe() { return () => {} },
	},
	sessions: { list: { getSnapshot: () => ({ byId: {}, projectionsBySession: {} }), subscribe() { return () => {} } } },
	workspaces: { list: { getSnapshot: () => [], subscribe() { return () => {} } }, create: async () => ({}) },
}

plugin.apply(ctx)

const section = slotRegistrations.find((row) => row.descriptor.name === 'settings.section')
assert.ok(section, 'settings.section must be registered')
assert.equal(section.descriptor.id, 'dsh-ide')

// ---- Desktop: click launches with openSettings ---------------------------
const panel = section.component({ close() {} })
assert.ok(panel, 'settings panel renders on Desktop')
const button = panel.children.find((child) => child?.props?.['data-dsh-ide-settings-open'] === 'editor')
assert.ok(button, 'settings panel has the open-IDE-settings button')
await button.props.onClick()
assert.equal(requests.length, 1, 'Desktop click POSTs exactly one launch')
assert.equal(requests[0].url, '/dsh-ide/launch')
assert.equal(requests[0].body.app, 'dsh-ide')
assert.equal(requests[0].body.focus, true)
assert.equal(requests[0].body.openSettings, true, 'Desktop click must request the settings tab')
assert.equal('path' in requests[0].body, false, 'settings handoff restores the last window, not a folder')
assert.equal(commands.length, 0, 'Desktop must not run a workbench command')

// ---- Inside IDE: click runs dsh.openSettings, no relaunch ----------------
requests.length = 0
sandbox.window.__DSH_IDE_CANVAS__ = {}
sandbox.window.__DSH_IDE__ = {
	runCommand(id, ...args) { commands.push({ method: id, args }); return Promise.resolve({ ok: true, value: null }) },
}
const embeddedPanel = section.component({ close() {} })
const embeddedButton = embeddedPanel.children.find((child) => child?.props?.['data-dsh-ide-settings-open'] === 'editor')
assert.ok(embeddedButton, 'settings panel still renders inside IDE')
await embeddedButton.props.onClick()
await Promise.resolve()
assert.equal(requests.length, 0, 'inside IDE must not relaunch')
assert.equal(commands.length, 1, 'inside IDE runs exactly one command')
assert.equal(commands[0].method, 'dsh.openSettings')
delete sandbox.window.__DSH_IDE_CANVAS__
delete sandbox.window.__DSH_IDE__

// ---- Startup-window control lives in the same section ---------------------
requests.length = 0
const functionChildren = panel.children.filter((child) => typeof child?.type === 'function')
assert.ok(functionChildren.length >= 2, 'settings section renders startup + editor-ai rows')
const sectionRow = functionChildren[0]
assert.ok(sectionRow, 'settings section renders the startup-window row component')
const startupPanel = sectionRow.type({ t: (key) => key, notify() {} })
assert.equal(startupPanel.props.role, 'radiogroup', 'startup control exposes a radiogroup')
assert.equal(startupPanel.props['data-dsh-ide-startup'], 'row')

const options = startupPanel.children.filter((child) => child?.props?.['data-dsh-ide-startup-option'])
assert.deepEqual(
	options.map((option) => option.props['data-dsh-ide-startup-option']),
	['ide', 'desktop', 'last'],
	'three product targets: IDE, Harness app, last closed window',
)
for (const option of options) {
	assert.equal(option.props.role, 'radio', 'each startup target is a radio')
	assert.equal(option.props['aria-checked'], 'false', 'nothing is checked before the GET resolves')
}

// Selecting a target writes the policy through the plugin route (no launch).
await options[0].props.onClick()
assert.equal(requests.length, 1, 'selecting a target POSTs exactly one policy write')
assert.equal(requests[0].url, '/dsh-ide/startup')
assert.deepEqual(requests[0].body, { target: 'ide' })

// ---- Editor AI model slots (tab / inlineEdit) -----------------------------
requests.length = 0
const editorAiRow = functionChildren[1]
const editorAiPanel = editorAiRow.type({
	t: (key) => key,
	notify() {},
	getLlm: () => ({
		listProviders: () => [{ id: 'deepseek', name: 'DeepSeek' }],
		listModels: async () => [{ id: 'chat', name: 'Chat', reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }],
		resolveModel: async () => ({ reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }),
	}),
	// Same Host directory as 「模型」页 — preferred over lazy llm.
	getRemote: () => ({
		models: {
			catalog: async () => ({
				ok: true,
				value: {
					groups: [{
						id: 'deepseek-account',
						name: 'DeepSeek Account',
						models: [{ id: 'chat', name: 'Chat', reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }],
					}],
				},
			}),
		},
	}),
})
assert.equal(editorAiPanel.props['data-dsh-ide-editor-ai'], 'row')
const slots = editorAiPanel.children.filter((child) => child?.props?.['data-dsh-ide-editor-ai-slot'])
assert.deepEqual(
	slots.map((slot) => slot.props['data-dsh-ide-editor-ai-slot']),
	['tab', 'inlineEdit'],
	'two independent editor-AI slots',
)
const findByProp = (node, prop) => {
	if (!node || typeof node !== 'object') return null
	if (node.props?.[prop] !== undefined) return node
	for (const child of node.children ?? []) {
		const hit = findByProp(child, prop)
		if (hit) return hit
	}
	return null
}
for (const slot of slots) {
	const modelSelect = findByProp(slot, 'data-dsh-ide-editor-ai-model')
	assert.ok(modelSelect, `slot ${slot.props['data-dsh-ide-editor-ai-slot']} has a model select`)
}

console.log('OK settings section: Desktop launches with openSettings, IDE runs dsh.openSettings, startup target POSTs /dsh-ide/startup, editor-ai slots present')
