// W4-REV item 2: full plugin apply→dispose→apply→dispose against a synthetic
// Host. Uses the same fixture shape as dsh-ide-plugin's own lifecycle probe.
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
import { fileURLToPath } from 'node:url'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'

const ELECTRON_VERSION = '44.11.5'
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'w4-rev-life-'))
const fixtureReal = realpathSync.native(fixture)
const sourceRoot = fileURLToPath(new URL('file:///D:/DSH-IDE/dsh-ide-plugin/'))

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
	const peers = {
		'dsh-tools': 'export function defineTool(x) { return x }\n',
		'dsh-subprocess': 'export function spawn() { throw new Error("not used in this probe") }\n',
		'schemastery': [
			'const z = {',
			'\tobject(shape) { return { type: "object", shape, description() { return this } } },',
			'\tstring() { return { type: "string", description() { return this } } },',
			'\tboolean() { return { type: "boolean", default(v) { this._default = v; return this }, description() { return this } } },',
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
const beforeSignals = Object.fromEntries(SIGNALS.map((s) => [s, process.listenerCount(s)]))
const liveTimers = () => (process._getActiveHandles?.() ?? [])
	.filter((h) => h?.constructor?.name === 'Timeout').length
const timersBefore = liveTimers()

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
	for (const entry of ['index.js', 'config.mjs', 'package.json']) cpSync(join(sourceRoot, entry), join(pluginRoot, entry))
	for (const dir of ['agent', 'launch', 'peer', 'shared']) cpSync(join(sourceRoot, dir), join(pluginRoot, dir), { recursive: true })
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

	const routes = []
	const policies = []
	const contexts = []
	const toolRegistrations = []
	const authRegistrations = []
	const authWithdrawals = []
	const originalRegister = function register(provider) {
		authRegistrations.push(provider)
		return async () => { authWithdrawals.push(provider) }
	}
	const connection = {
		createPeer(options) {
			return {
				id: 'peer-' + randomUUID().slice(0, 8),
				principal: options?.principal ?? { kind: 'editor' },
				signal: { aborted: false, addEventListener() {} },
				dispose: async () => {},
			}
		},
		authentication: { register: originalRegister },
	}
	const services = {
		webServer: {
			port: 45991,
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
	function makeScope() {
		const disposers = []
		const scope = {
			effect(factory) {
				const dispose = factory()
				if (typeof dispose === 'function') disposers.push(dispose)
				return dispose
			},
			on() { return () => {} },
			get(name) { return services[name] },
			dispose() {
				for (const dispose of disposers.splice(0).reverse()) dispose()
			},
			scope: null,
			disposers,
		}
		scope.scope = scope
		return scope
	}
	function makeCtx() {
		const ctx = makeScope()
		const injectedScopes = []
		for (const [name, service] of Object.entries(services)) ctx[name] = service
		ctx.inject = (deps, callback) => {
			const inner = makeScope()
			injectedScopes.push(inner)
			for (const dep of deps) inner[dep] = services[dep]
			return callback(inner)
		}
		ctx.injectedScopes = injectedScopes
		return ctx
	}

	const { ensureHostPeers } = await import(pathToFileURL(join(pluginRoot, 'launch/host-peers.mjs')).href)
	const wired = ensureHostPeers({ pluginRoot, env: process.env })
	assert.equal(wired.ok, true, `host peers: ${wired.error}`)
	const entry = await import(pathToFileURL(join(pluginRoot, 'index.js')).href)
	const rounds = []
	for (let round = 1; round <= 2; round += 1) {
		const ctx = makeCtx()
		entry.apply(ctx, { appDir })
		const snapshot = {
			round,
			routes: routes.length,
			policies: policies.length,
			contexts: contexts.length,
			auth: authRegistrations.length,
			signals: Object.fromEntries(SIGNALS.map((s) => [s, process.listenerCount(s) - beforeSignals[s]])),
			tools: toolRegistrations.length,
			endpoint: existsSync(join(dshHome, 'dsh-ide-endpoint.json')),
			credential: existsSync(join(dshHome, 'dsh-ide-editor-credential.json')),
		}
		for (const dispose of ctx.disposers.splice(0).reverse()) dispose()
		for (const scope of ctx.injectedScopes.splice(0).reverse()) {
			for (const dispose of scope.disposers.splice(0).reverse()) dispose()
		}
		await new Promise((resolve) => setTimeout(resolve, 20))
		snapshot.after = {
			routes: routes.length,
			policies: policies.length,
			contexts: contexts.length,
			authWithdrawals: authWithdrawals.length,
			signals: Object.fromEntries(SIGNALS.map((s) => [s, process.listenerCount(s) - beforeSignals[s]])),
			tools: toolRegistrations.length,
			timers: liveTimers() - timersBefore,
			endpoint: existsSync(join(dshHome, 'dsh-ide-endpoint.json')),
			credential: existsSync(join(dshHome, 'dsh-ide-editor-credential.json')),
		}
		assert.ok(snapshot.routes > 0, 'routes registered')
		assert.equal(snapshot.policies, 1)
		assert.equal(snapshot.contexts, 1)
		assert.equal(snapshot.tools, 0, 'no ide tools without poller')
		assert.equal(snapshot.after.routes, 0, `routes residue=${snapshot.after.routes}`)
		assert.equal(snapshot.after.policies, 0, `policy residue=${snapshot.after.policies}`)
		assert.equal(snapshot.after.contexts, 0, `context residue=${snapshot.after.contexts}`)
		assert.equal(snapshot.after.tools, 0, `tools residue=${snapshot.after.tools}`)
		assert.equal(snapshot.after.timers, 0, `timer residue=${snapshot.after.timers}`)
		for (const signal of SIGNALS) assert.equal(snapshot.after.signals[signal], 0, `${signal} residue=${snapshot.after.signals[signal]}`)
		assert.equal(snapshot.after.endpoint, false, 'endpoint cleared')
		assert.equal(snapshot.after.credential, false, 'credential cleared')
		rounds.push(snapshot)
	}
	assert.equal(authWithdrawals.length, 2, 'each auth registration withdrawn')
	console.log('C6.DATA ' + JSON.stringify(rounds))
	console.log('C6 PASS apply/dispose/apply/dispose: no route/policy/context/tool/timer/signal/discovery residue')
} finally {
	restoreEnv()
	rmSync(fixture, { recursive: true, force: true })
	console.log(`FIXTURE_REMOVED ${fixture}`)
}
