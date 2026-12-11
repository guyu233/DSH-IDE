#!/usr/bin/env node
/**
 * New-Session row IDE option: opens an IDE with NO folder open.
 *
 * The 应用 (application) menu is Desktop-shell-owned and has no plugin extension
 * point (no client slot, no contextMenus target family, no Host menu service).
 * `conversation.hero.options` is the New-Session row's only plugin seat:
 * "compact options right-aligned in the New Session row after the workspace and
 * preset controls".
 *
 * The Host already accepts a folder-less launch: `/dsh-ide/launch` treats `path`
 * as optional and starts cold without a directory argument. This probe pins the
 * client half: the option must exist on that slot, must POST a body with no
 * `path`, must stay unmounted inside the DSH-IDE workbench, and must not leave a
 * second entry on the sidebar foot.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'catalog', 'client.js'), 'utf8')

const requests = []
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
		requests.push({ url, body: JSON.parse(init?.body ?? '{}') })
		return Promise.resolve({ ok: true, status: 200, text: async () => '' })
	},
	HTMLElement: class {},
	InputEvent: class {},
	Node: class {},
	CustomEvent: class {},
	Element: class {},
}
sandbox.globalThis = sandbox
let registration
vm.runInNewContext(source, sandbox, { filename: 'catalog/client.js' })
assert.ok(registration, 'client must register with __ModuleLoader__')

const React = {
	createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
	useState() { return [false, () => {}] },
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
	effect(factory) {
		const dispose = factory()
		return typeof dispose === 'function' ? dispose : () => {}
	},
	inject() {},
	locale: {
		register() { return () => {} },
		bind() { return (key) => key },
		subscribe() { return () => {} },
	},
	contextMenus: {
		register() { return () => {} },
		notify() {},
	},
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

// ---- the option exists on the New-Session row list slot -----------------
const option = slotRegistrations.find((row) => row.descriptor.name === 'conversation.hero.options')
assert.ok(option, 'conversation.hero.options must be registered')
assert.equal(typeof option.descriptor.id, 'string', 'list slot registration needs a stable id')
assert.ok(option.descriptor.id.startsWith('dsh-ide.'), 'option id must stay namespaced')
assert.equal(
	slotRegistrations.some((row) => row.descriptor.name === 'sidebar.footer.action'),
	false,
	'the sidebar foot must not carry a second editor entry',
)

// ---- clicking it launches with NO folder --------------------------------
const element = option.component({})
assert.ok(element, 'option must render outside the IDE workbench')
const onClick = element.props?.onClick
assert.equal(typeof onClick, 'function', 'option must be clickable')

await onClick()
assert.equal(requests.length, 1, 'click must POST exactly one launch')
assert.equal(requests[0].url, '/dsh-ide/launch')
assert.equal(requests[0].body.app, 'dsh-ide')
assert.equal(requests[0].body.focus, true, 'a menu click is an intentional focus')
assert.equal('path' in requests[0].body, false, 'the footer action must not send a folder')

// ---- inside the DSH-IDE workbench the entry is redundant ----------------
// The workbench installs both markers; either one means "already inside the IDE".
for (const marker of ['__DSH_IDE_CANVAS__', '__DSH_IDE_THEME__']) {
	sandbox.window[marker] = {}
	assert.equal(option.component({}), null, `option must stay unmounted inside DSH-IDE (${marker})`)
	delete sandbox.window[marker]
}
assert.ok(option.component({}), 'option must come back outside DSH-IDE')

console.log('OK new-session row option launches a folder-less IDE and hides inside DSH-IDE')
