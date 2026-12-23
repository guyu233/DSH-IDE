#!/usr/bin/env node
/**
 * Whole-plugin lifecycle: apply() then full unload must leave no residue.
 *
 * Every other probe checks one module. This one runs the real entry against a
 * test-owned synthetic Desktop install and a stub Cordis ctx, then asserts the
 * Host-facing state is exactly what it was before apply:
 *   - process-level exit hooks removed
 *   - official EditorPeer session withdrawn: no Host factory mutation,
 *     authentication provider unregistered, Peer disposed
 *   - webServer routes, remoteAccess policies and systemPrompt contexts gone
 *   - discovery endpoint + credential files cleared
 *
 * Isolation: DSH_HOME / LOCALAPPDATA / USERPROFILE / DSH_DESKTOP_* are pointed
 * into the mkdtemp fixture BEFORE the plugin modules are imported (endpoint
 * paths and the trace file are module-level constants).
 */
import assert from 'node:assert/strict'
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const ELECTRON_VERSION = '44.11.5'
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-lifecycle-'))
const fixtureReal = realpathSync.native(fixture)

function assertOwnTempRoot(dir) {
	const rel = relative(TMP_ROOT, dir)
	assert.ok(rel !== '' && !rel.startsWith('..') && !/^[A-Za-z]:/.test(rel), 'refusing non-temp root: ' + dir)
}

function writeSyntheticInstall(install) {
	writeFileSync(join(install, 'DeepSeek Harness.exe'), 'MZ-fake-exe')
	writeFileSync(join(install, 'version'), ELECTRON_VERSION + '\n')
	for (const name of ['ffmpeg.dll', 'icudtl.dat', 'resources.pak', 'LICENSE.electron.txt', 'LICENSES.chromium.html']) {
		writeFileSync(join(install, name), 'fake-' + name)
	}
	mkdirSync(join(install, 'locales'), { recursive: true })
	writeFileSync(join(install, 'locales', 'en-US.pak'), 'fake-locale')
	mkdirSync(join(install, 'resources'), { recursive: true })
	for (const name of ['icon.png', 'tray.ico', 'app.asar']) writeFileSync(join(install, 'resources', name), 'fake-' + name)

	const unpacked = join(install, 'resources', 'app.asar.unpacked', 'dsh', 'node_modules')
	mkdirSync(join(unpacked, '@vscode', 'ripgrep-win32-x64', 'bin'), { recursive: true })
	writeFileSync(join(unpacked, '@vscode', 'ripgrep-win32-x64', 'bin', 'rg.exe'), 'fake-rg')
	mkdirSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', 'conpty'), { recursive: true })
	for (const name of ['conpty.node', 'conpty_console_list.node']) {
		writeFileSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', name), 'fake-' + name)
	}
	for (const name of ['conpty.dll', 'OpenConsole.exe']) {
		writeFileSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', 'conpty', name), 'fake-' + name)
	}

	// Host peers the plugin declares; schemastery must evaluate config.mjs.
	const peers = {
		'dsh-tools': [
			'export function defineTool(options) { return { ...options } }',
			'export default { defineTool }',
			'',
		].join('\n'),
		'dsh-subprocess': 'export function spawn() { throw new Error("not used in this probe") }\n',
		'schemastery': [
			'const z = {',
			'\tobject(shape) { return { type: "object", shape, description() { return this } } },',
			'\tstring() { return { type: "string", description() { return this } } },',
			'\tboolean() { return { type: "boolean", default(v) { this._default = v; return this }, description() { return this } } },',
			'\tnumber() { return { type: "number", min() { return this }, max() { return this }, description() { return this } } },',
			'}',
			'export default z',
			'',
		].join('\n'),
	}
	for (const [name, body] of Object.entries(peers)) {
		const dir = join(unpacked, '@deepseek-ai', name)
		mkdirSync(dir, { recursive: true })
		writeFileSync(join(dir, 'package.json'), JSON.stringify({
			name: `@deepseek-ai/${name}`,
			version: name === 'schemastery' ? '3.19.0' : '0.2.3-alpha.4',
			type: 'module',
			main: './index.js',
		}), 'utf8')
		writeFileSync(join(dir, 'index.js'), body, 'utf8')
	}

	const primary = join(install, 'resources', 'runtime', 'primary-runtime')
	mkdirSync(join(primary, 'dependencies', 'node', 'bin'), { recursive: true })
	writeFileSync(join(primary, 'dependencies', 'node', 'bin', 'node.exe'), 'fake-node')
	writeFileSync(join(primary, 'runtime.json'), JSON.stringify({ desktopVersion: ELECTRON_VERSION }))
	mkdirSync(join(primary, 'dependencies', 'pnpm', 'bin'), { recursive: true })
	writeFileSync(join(primary, 'dependencies', 'pnpm', 'bin', 'pnpm.cjs'), '// fake pnpm')
	writeFileSync(join(primary, 'dependencies', 'pnpm', 'bin', 'pnpx.cjs'), '// fake pnpx')
	mkdirSync(join(primary, 'dependencies', 'python'), { recursive: true })
	writeFileSync(join(primary, 'dependencies', 'python', 'python.exe'), 'fake-python')
	writeFileSync(join(install, 'resources', 'runtime', 'versions.json'), JSON.stringify({ node: '24.22.3', pnpm: '12.16.0' }))
	mkdirSync(join(install, 'resources', 'runtime', 'cli', 'bin'), { recursive: true })
}

function writeSyntheticApp(appDir) {
	writeFileSync(join(appDir, 'package.json'), JSON.stringify({ name: 'fake-dsh-ide' }))
	mkdirSync(join(appDir, 'out'), { recursive: true })
	writeFileSync(join(appDir, 'out', 'main.js'), '// fake main')
	writeFileSync(join(appDir, 'out', 'cli.js'), '// fake cli')
	mkdirSync(join(appDir, 'node_modules', '@vscode', 'ripgrep-universal', 'bin', 'win32-x64'), { recursive: true })
	mkdirSync(join(appDir, 'node_modules', 'node-pty', 'build', 'Release', 'conpty'), { recursive: true })
}

const savedEnv = {}
function setEnv(patch) {
	for (const [k, v] of Object.entries(patch)) {
		savedEnv[k] = process.env[k]
		if (v === undefined) delete process.env[k]
		else process.env[k] = v
	}
}
function restoreEnv() {
	for (const [k, v] of Object.entries(savedEnv)) {
		if (v === undefined) delete process.env[k]
		else process.env[k] = v
	}
}

const SIGNALS = ['exit', 'SIGINT', 'SIGTERM']

try {
	assertOwnTempRoot(fixtureReal)
	const install = join(fixture, 'install')
	const appDir = join(fixture, 'app')
	const localAppData = join(fixture, 'localappdata')
	const dshHome = join(fixture, 'dsh-home')
	const home = join(fixture, 'home')
	const pluginRoot = join(fixture, 'plugin')
	for (const dir of [install, appDir, localAppData, dshHome, home, pluginRoot]) mkdirSync(dir, { recursive: true })
	writeSyntheticInstall(install)
	writeSyntheticApp(appDir)

	// Copy the runtime tree (never node_modules / scripts / dist).
	const sourceRoot = join(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
	cpSync(join(sourceRoot, 'package.json'), join(pluginRoot, 'package.json'))
	cpSync(join(sourceRoot, 'src'), join(pluginRoot, 'src'), { recursive: true })
	// The borrow layer only writes the dsh-ide.cmd shim when this shipped CLI
	// helper is present (package.json files[] ships it).
	mkdirSync(join(pluginRoot, 'scripts'), { recursive: true })
	cpSync(join(sourceRoot, 'scripts', 'dsh-ide-open.mjs'), join(pluginRoot, 'scripts', 'dsh-ide-open.mjs'))

	const primaryRuntime = join(install, 'resources', 'runtime', 'primary-runtime')
	setEnv({
		DSH_HOME: dshHome,
		LOCALAPPDATA: localAppData,
		USERPROFILE: home,
		HOME: home,
		DSH_DESKTOP_PRIMARY_RUNTIME_DIR: primaryRuntime,
		DSH_DESKTOP_DSH_DIR: install,
	})

	// ---- stub Cordis ctx -------------------------------------------------
	const routes = []
	const policies = []
	const contexts = []
	const toolRegistrations = []
	const legacyEditorFactory = 'create' + 'Editor' + 'Peer'
	const authRegistrations = []
	const authWithdrawals = []
	const originalRegister = function register(provider) {
		authRegistrations.push(provider)
		return async () => { authWithdrawals.push(provider) }
	}
	const connection = {
		disposed: false,
		createPeer(options) {
			return {
				id: 'peer-1',
				principal: options?.principal ?? { kind: 'editor' },
				signal: { aborted: false, addEventListener() {} },
				dispose: async () => {},
			}
		},
		authentication: { register: originalRegister },
	}
	const services = {
		webServer: {
			port: 45999,
			register(route) {
				routes.push(route)
				return () => {
					const i = routes.indexOf(route)
					if (i >= 0) routes.splice(i, 1)
				}
			},
		},
		connection,
		'connection.authentication': connection.authentication,
		remoteAccess: {
			registerPolicy(name, policy) {
				policies.push({ name, policy })
				return () => {
					const i = policies.findIndex((row) => row.policy === policy)
					if (i >= 0) policies.splice(i, 1)
				}
			},
		},
		typert: { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] },
		sessions: { list: () => [] },
		workspaceRegistry: { list: () => [] },
		tools: {
			register(tool) {
				toolRegistrations.push(tool)
				return () => {
					const i = toolRegistrations.indexOf(tool)
					if (i >= 0) toolRegistrations.splice(i, 1)
				}
			},
		},
		systemPrompt: {
			context(descriptor) {
				contexts.push(descriptor)
				return () => {
					const i = contexts.indexOf(descriptor)
					if (i >= 0) contexts.splice(i, 1)
				}
			},
		},
	}

	const disposers = []
	function makeScope() {
		const scope = {
			effect(factory) {
				const dispose = factory()
				if (typeof dispose === 'function') disposers.push(dispose)
				return dispose
			},
			on() {
				return () => {}
			},
			get(name) {
				return services[name]
			},
			dispose() {},
		}
		scope.scope = scope
		return scope
	}
	const ctx = makeScope()
	for (const [name, service] of Object.entries(services)) ctx[name] = service
	ctx.inject = (deps, callback) => {
		const scope = makeScope()
		for (const dep of deps) scope[dep] = services[dep]
		callback(scope)
		return () => {}
	}

	const before = Object.fromEntries(SIGNALS.map((s) => [s, process.listenerCount(s)]))
	/**
	 * Live Node timers are the one residue class a route/listener count cannot
	 * see: a leaked `setInterval` keeps the Host awake and re-fires forever.
	 * Counted by kind so an unrelated socket/handle cannot mask a timer leak.
	 */
	const liveTimers = () => (process._getActiveHandles?.() ?? [])
		.filter(handle => handle?.constructor?.name === 'Timeout')
		.length
	const timersBefore = liveTimers()

	// ---- install-time peer wiring (must precede import) -------------------
	// index.js statically re-exports config.mjs, which imports the schemastery
	// peer — so peers are wired at install time, before the Host imports us.
	const { ensureHostPeers } = await import(pathToFileURL(join(pluginRoot, 'src/adapters/runtime/host-peers.ts')).href)
	const wired = ensureHostPeers({ pluginRoot, env: process.env })
	assert.equal(wired.ok, true, `host peers must wire before import: ${wired.error}`)

	// ---- apply -----------------------------------------------------------
	const entry = await import(pathToFileURL(join(pluginRoot, 'src', 'index.ts')).href)
	entry.apply(ctx, { appDir })

	assert.ok(routes.length > 0, 'session control routes registered')
	assert.equal(policies.length, 1, 'editor access policy registered once')
	assert.equal(contexts.length, 1, 'auto-context registered on systemPrompt')
	await new Promise(r => setTimeout(r, 30))
	assert.deepEqual(toolRegistrations.map(t => t.name), ['scm_status'], 'exactly one HOST-TOOL registered without any IDE poller')
	assert.equal(connection[legacyEditorFactory], undefined, 'no EditorPeer factory may be installed on Host')
	assert.equal(connection.authentication.register, originalRegister, 'Host authentication.register must not be wrapped')
	assert.equal(authRegistrations.length, 1, 'one editor authentication provider registered')
	assert.equal(typeof authRegistrations[0]?.authenticate, 'function', 'provider authenticates editor requests')
	for (const signal of SIGNALS) {
		assert.equal(process.listenerCount(signal), before[signal] + 1, `${signal} hook installed`)
	}

	// install runs on apply; wait for the ready stamp it writes.
	const stampFile = join(localAppData, 'dsh-ide', 'ready-stamp.json')
	for (let i = 0; i < 100 && !existsSync(stampFile); i += 1) {
		await new Promise((resolve) => setTimeout(resolve, 50))
	}
	if (!existsSync(stampFile)) {
		const traceFile = join(dshHome, 'dsh-ide-trace.log')
		const tail = existsSync(traceFile)
			? readFileSync(traceFile, 'utf8').split('\n').slice(-12).join('\n')
			: '(no trace file)'
		assert.fail('install prepare completed on apply; trace tail:\n' + tail)
	}
	assert.ok(existsSync(join(dshHome, 'dsh-ide-endpoint.json')), 'discovery endpoint published')
	assert.ok(existsSync(join(dshHome, 'dsh-ide-editor-credential.json')), 'credential published')
	// Every plugin state file must honour DSH_HOME — no stray writes to ~/.dsh.
	assert.ok(existsSync(join(dshHome, 'dsh-ide-trace.log')), 'trace log must live under DSH_HOME')
	assert.equal(
		existsSync(join(home, '.dsh', 'dsh-ide-trace.log')),
		false,
		'trace log must not be written to the user home when DSH_HOME is set',
	)

	// ---- unload: no residue ---------------------------------------------
	const wiredRoutes = routes.length
	for (const dispose of disposers.reverse()) {
		if (typeof dispose === 'function') dispose()
	}

	for (const signal of SIGNALS) {
		assert.equal(process.listenerCount(signal), before[signal], `${signal} hook must be removed on unload`)
	}
	assert.equal(connection[legacyEditorFactory], undefined, 'no EditorPeer factory residue after unload')
	assert.equal(connection.authentication.register, originalRegister, 'Host authentication.register unchanged after unload')
	assert.equal(authWithdrawals.length, 1, 'editor authentication provider withdrawn on unload')
	assert.equal(routes.length, 0, 'no route may survive unload')
	assert.equal(policies.length, 0, 'no access policy may survive unload')
	assert.equal(contexts.length, 0, 'no systemPrompt context may survive unload')
	assert.equal(toolRegistrations.length, 0, 'no tool may survive unload')
	assert.equal(liveTimers(), timersBefore, 'no timer may survive unload')
	assert.equal(existsSync(join(dshHome, 'dsh-ide-endpoint.json')), false, 'endpoint cleared on unload')
	assert.equal(existsSync(join(dshHome, 'dsh-ide-editor-credential.json')), false, 'credential cleared on unload')

	// ---- HMR: a second apply on the same Host services must be idempotent ----
	// Cordis re-enables a plugin by apply → unload → apply in the same process.
	// Module-level caches (host-exit hooks, borrow env, trace file) must not make
	// the second instance thinner than the first.
	disposers.length = 0
	const ctx2 = makeScope()
	for (const [name, service] of Object.entries(services)) ctx2[name] = service
	ctx2.inject = ctx.inject
	entry.apply(ctx2, { appDir })

	assert.equal(routes.length, wiredRoutes, 're-apply restores the same control surface')
	assert.equal(policies.length, 1, 're-apply registers the access policy once')
	assert.equal(contexts.length, 1, 're-apply registers one systemPrompt context')
	assert.equal(connection[legacyEditorFactory], undefined, 're-apply still installs no Host factory')
	assert.equal(authRegistrations.length, 2, 're-apply registers a fresh editor authentication provider')
	assert.equal(authWithdrawals.length, 1, 'previous provider already withdrawn before re-apply')
	for (const signal of SIGNALS) {
		assert.equal(process.listenerCount(signal), before[signal] + 1, `re-apply installs ${signal} hook once`)
	}
	assert.ok(existsSync(join(dshHome, 'dsh-ide-endpoint.json')), 're-apply republishes discovery')

	for (const dispose of disposers.reverse()) {
		if (typeof dispose === 'function') dispose()
	}
	for (const signal of SIGNALS) {
		assert.equal(process.listenerCount(signal), before[signal], `${signal} hook removed after second unload`)
	}
	assert.equal(connection[legacyEditorFactory], undefined, 'no Host factory residue after second unload')
	assert.equal(authWithdrawals.length, 2, 'second provider withdrawn after second unload')
	assert.equal(routes.length, 0, 'no route survives the second unload')
	assert.equal(policies.length, 0, 'no policy survives the second unload')
	assert.equal(contexts.length, 0, 'no context survives the second unload')
	assert.equal(toolRegistrations.length, 0, 'no tool may survive the second unload')
	assert.equal(liveTimers(), timersBefore, 'no timer survives the second unload')
	assert.equal(existsSync(join(dshHome, 'dsh-ide-endpoint.json')), false, 'endpoint cleared after second unload')

	console.log(`OK plugin lifecycle: apply wired ${wiredRoutes} routes, unload left no residue, re-apply idempotent`)
} finally {
	restoreEnv()
	assertOwnTempRoot(fixtureReal)
	rmSync(fixtureReal, { recursive: true, force: true })
	assert.equal(existsSync(fixtureReal), false, 'fixture removed')
	// The trace sink captures its path at import time, so a timer that fires
	// after the fixture is removed would recreate `<fixture>/dsh-home`. Sweep it
	// once more at exit, after every timer has stopped.
	process.once('exit', () => rmSync(fixtureReal, { recursive: true, force: true }))
}
