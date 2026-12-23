#!/usr/bin/env node
/**
 * Reversibility ledger: four full load → dispose cycles of the real plugin entry.
 *
 * `probe-plugin-lifecycle.test.mjs` asserts one apply/unload/re-apply cycle leaves
 * no residue. This script answers the stricter question the acceptance bar asks:
 * does residue *accumulate* as cycles repeat? It runs `apply()` four times,
 * disposing between each, and samples after every phase:
 *
 *   process signal hooks · live Timeouts · active handles · Host-facing
 *   registrations (routes, access policies, systemPrompt contexts, tools,
 *   authentication providers) · `process.env` key count · heap used
 *
 * The values are printed as a table, so a per-cycle leak shows up as a rising
 * column rather than a single pass/fail bit. Exit code is 0 only when every
 * count returns to its baseline after the last dispose.
 *
 * Usage: node packages/host/scripts/probe-reversibility-ledger.test.mjs
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ELECTRON_VERSION = '44.11.5'
const CYCLES = 4
/**
 * Q53: the heap ledger measures retained memory, not one-time V8 compilation.
 * A first load pays a one-time compile cost (bytecode / feedback vectors, ~400 KB)
 * that stays resident forever and is not a per-cycle leak. Warm up before the
 * baseline so the ledger compares steady state to steady state.
 */
const WARMUP_CYCLES = 20

/**
 * `--phases` runs one load and one dispose in a brand-new process and prints a
 * single JSON line. The in-process ledger reuses the same fixture through
 * `DSH_IDE_LEDGER_FIXTURE` and compares against it: a fresh process cannot have
 * a leak, so it is the ground truth for "what a correct load looks like".
 */
const PHASES_MODE = process.argv.includes('--phases')
const REUSED_FIXTURE = process.env.DSH_IDE_LEDGER_FIXTURE
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = REUSED_FIXTURE ?? mkdtempSync(join(TMP_ROOT, 'dsh-ide-ledger-'))
const fixtureReal = realpathSync.native(fixture)

const SIGNALS = ['exit', 'SIGINT', 'SIGTERM']

/** Synthetic Desktop install: enough for borrow + install-prepare to resolve. */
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
		'dsh-tools': ['export function defineTool(options) { return { ...options } }', 'export default { defineTool }', ''].join('\n'),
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
	for (const [key, value] of Object.entries(patch)) {
		savedEnv[key] = process.env[key]
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
}
function restoreEnv() {
	for (const [key, value] of Object.entries(savedEnv)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
}

const liveTimers = () => (process._getActiveHandles?.() ?? []).filter((h) => h?.constructor?.name === 'Timeout').length
const activeHandles = () => (process._getActiveHandles?.() ?? []).length
const envKeys = () => Object.keys(process.env).length
/** Q53: force a full GC before reading heapUsed — without it the number includes uncollected garbage and is ±1-2 MB noise. */
setFlagsFromString('--expose_gc')
const gcForHeap = runInNewContext('gc')
const heapMb = () => {
	for (let i = 0; i < 3; i++) gcForHeap()
	return Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
}

let sampleSeq = 0
function sample(label, state) {
	const row = {
		cycle: label,
		signals: SIGNALS.reduce((sum, signal) => sum + process.listenerCount(signal), 0),
		timers: liveTimers(),
		handles: activeHandles(),
		routes: state.routes.length,
		policies: state.policies.length,
		contexts: state.contexts.length,
		tools: state.tools.length,
		auth: state.authRegistrations.length - state.authWithdrawals.length,
		envKeys: envKeys(),
		heapMb: heapMb(),
	}
	sampleSeq += 1
	return row
}

try {
	const install = join(fixture, 'install')
	const appDir = join(fixture, 'app')
	const localAppData = join(fixture, 'localappdata')
	const dshHome = join(fixture, 'dsh-home')
	const home = join(fixture, 'home')
	const pluginRoot = join(fixture, 'plugin')
	for (const dir of [install, appDir, localAppData, dshHome, home, pluginRoot]) mkdirSync(dir, { recursive: true })
	writeSyntheticInstall(install)
	writeSyntheticApp(appDir)

	const sourceRoot = join(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
	cpSync(join(sourceRoot, 'package.json'), join(pluginRoot, 'package.json'))
	cpSync(join(sourceRoot, 'dist'), join(pluginRoot, 'dist'), { recursive: true })
	mkdirSync(join(pluginRoot, 'scripts'), { recursive: true })
	cpSync(join(sourceRoot, 'scripts', 'dsh-ide-open.mjs'), join(pluginRoot, 'scripts', 'dsh-ide-open.mjs'))

	setEnv({
		DSH_HOME: dshHome,
		LOCALAPPDATA: localAppData,
		USERPROFILE: home,
		HOME: home,
		DSH_DESKTOP_PRIMARY_RUNTIME_DIR: join(install, 'resources', 'runtime', 'primary-runtime'),
		DSH_DESKTOP_DSH_DIR: install,
		// Keep host-peer extraction inside the fixture so the run leaves no residue.
		DSH_IDE_HOST_PACKAGES_DIR: join(fixture, 'host-packages'),
	})

	// ---- Host service stubs that record every registration ------------------
	const state = { routes: [], policies: [], contexts: [], tools: [], authRegistrations: [], authWithdrawals: [] }
	const connection = {
		createPeer: (options) => ({
			id: 'peer-1',
			principal: options?.principal ?? { kind: 'editor' },
			signal: { aborted: false, addEventListener() {} },
			dispose: async () => {},
		}),
		authentication: {
			register(provider) {
				state.authRegistrations.push(provider)
				return async () => { state.authWithdrawals.push(provider) }
			},
		},
	}
	const services = {
		webServer: {
			port: 45999,
			register(route) {
				state.routes.push(route)
				return () => {
					const i = state.routes.indexOf(route)
					if (i >= 0) state.routes.splice(i, 1)
				}
			},
		},
		connection,
		'connection.authentication': connection.authentication,
		remoteAccess: {
			registerPolicy(name, policy) {
				state.policies.push({ name, policy })
				return () => {
					const i = state.policies.findIndex((row) => row.policy === policy)
					if (i >= 0) state.policies.splice(i, 1)
				}
			},
		},
		typert: { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] },
		sessions: { list: () => [] },
		workspaceRegistry: { list: () => [] },
		tools: {
			register(tool) {
				state.tools.push(tool)
				return () => {
					const i = state.tools.indexOf(tool)
					if (i >= 0) state.tools.splice(i, 1)
				}
			},
		},
		systemPrompt: {
			context(descriptor) {
				state.contexts.push(descriptor)
				return () => {
					const i = state.contexts.indexOf(descriptor)
					if (i >= 0) state.contexts.splice(i, 1)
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

	const { ensureHostPeers } = await import(pathToFileURL(join(pluginRoot, 'dist/adapters/runtime/host-peers.js')).href)
	const wired = ensureHostPeers({ pluginRoot, env: process.env })
	assert.equal(wired.ok, true, `host peers must wire before import: ${wired.error}`)
	const entry = await import(pathToFileURL(join(pluginRoot, 'dist', 'index.js')).href)

	const rows = []
	const baseline = sample('baseline', state)

	const loadOnce = async (cycle) => {
		const ctx = makeScope()
		for (const [name, service] of Object.entries(services)) ctx[name] = service
		ctx.inject = (deps, callback) => {
			const scope = makeScope()
			for (const dep of deps) scope[dep] = services[dep]
			callback(scope)
			return () => {}
		}
		entry.apply(ctx, { appDir })
		// Let install-prepare and the async peer wiring settle before sampling.
		await new Promise((resolve) => setTimeout(resolve, 60))
		return sample(`load ${cycle}`, state)
	}

	const disposeAll = async (cycle) => {
		for (const dispose of disposers.splice(0).reverse()) {
			if (typeof dispose === 'function') dispose()
		}
		await new Promise((resolve) => setTimeout(resolve, 60))
		return sample(`dispose ${cycle}`, state)
	}

	if (PHASES_MODE) {
		const loaded = await loadOnce('phase')
		const disposed = await disposeAll('phase')
		const pick = ({ signals, routes, policies, contexts, tools, auth }) => ({ signals, routes, policies, contexts, tools, auth })
		process.stdout.write(JSON.stringify({ load: pick(loaded), dispose: pick(disposed) }) + '\n')
	} else {
	for (let warm = 0; warm < WARMUP_CYCLES; warm += 1) {
		await loadOnce('warm ' + warm)
		await disposeAll('warm ' + warm)
	}
	const baseline = sample('baseline', state)
	for (let cycle = 1; cycle <= CYCLES; cycle += 1) {
		// A cycle must start from the same Host state the previous dispose left,
		// otherwise "routes stayed at 10" could just as well mean a leak that the
		// next load writes over. Assert the slate really is clean.
		assert.equal(state.routes.length, 0, `cycle ${cycle} must start with no routes registered`)
		assert.equal(state.policies.length, 0, `cycle ${cycle} must start with no access policy`)
		assert.equal(state.contexts.length, 0, `cycle ${cycle} must start with no systemPrompt context`)
		assert.equal(state.tools.length, 0, `cycle ${cycle} must start with no tool`)
		rows.push(await loadOnce(cycle))
		rows.push(await disposeAll(cycle))
	}

	// ---- report -------------------------------------------------------------
	const columns = ['cycle', 'signals', 'timers', 'handles', 'routes', 'policies', 'contexts', 'tools', 'auth', 'envKeys', 'heapMb']
	const width = Object.fromEntries(columns.map((k) => [k, Math.max(k.length, ...rows.map((r) => String(r[k]).length))]))
	const line = (row) => columns.map((k) => String(row[k]).padEnd(width[k])).join('  ')
	console.log(line(baseline))
	console.log(columns.map((k) => '-'.repeat(width[k])).join('  '))
	for (const row of rows) console.log(line(row))

	// ---- assertions: every count must return to baseline after the last dispose
	const final = rows.at(-1)
	for (const key of columns.slice(1)) {
		if (key === 'heapMb') {
			// Q53: heapUsed is rounded to whole MB and carries ±1-2 MB of noise even after forced GC
			// (see the heapMb helper). Allow that noise band; a leak still grows across the 4 cycles.
			assert.ok(Math.abs(final[key] - baseline[key]) <= 2, `heapMb must return to baseline (±2 MB noise) after ${CYCLES} cycles (baseline ${baseline[key]}, now ${final[key]})`)
			continue
		}
		assert.equal(final[key], baseline[key], `${key} must return to baseline after ${CYCLES} cycles (baseline ${baseline[key]}, now ${final[key]})`)
	}
	// Every load must reach the same size, i.e. no cycle is thinner than the first.
	const firstLoad = rows[0]
	for (const row of rows.filter((r) => r.cycle.startsWith('load'))) {
		assert.equal(row.routes, firstLoad.routes, `${row.cycle} must wire the same ${firstLoad.routes} routes`)
		assert.equal(row.auth, firstLoad.auth, `${row.cycle} must hold exactly one auth provider`)
	}

	/**
	 * A count that never moves proves nothing on its own: `routes` is the size of
	 * an array that a leaked registration would also keep at the same length. So
	 * the ledger is cross-checked by running one fresh process per phase — its
	 * numbers are the ground truth this in-process run must reproduce.
	 */
	const fresh = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--phases'], {
		encoding: 'utf8',
		env: { ...process.env, DSH_IDE_LEDGER_FIXTURE: fixture },
	})
	assert.equal(fresh.status, 0, `fresh-process phase run failed:\n${fresh.stderr || fresh.stdout}`)
	const phases = JSON.parse(fresh.stdout.trim().split('\n').at(-1))
	for (const phase of ['load', 'dispose']) {
		const inProcess = rows.find((r) => r.cycle.startsWith(phase))
		assert.deepEqual(
			{ signals: inProcess.signals, routes: inProcess.routes, policies: inProcess.policies, contexts: inProcess.contexts, tools: inProcess.tools, auth: inProcess.auth },
			{ signals: phases[phase].signals, routes: phases[phase].routes, policies: phases[phase].policies, contexts: phases[phase].contexts, tools: phases[phase].tools, auth: phases[phase].auth },
			`in-process ${phase} must match a fresh process`,
		)
	}

	console.log(`\nOK reversibility ledger: ${CYCLES} load/dispose cycles, no residue growth, final state == baseline`)
	}
} finally {
	restoreEnv()
	assert.ok(!relative(TMP_ROOT, fixtureReal).startsWith('..'), 'refusing non-temp root')
	rmSync(fixtureReal, { recursive: true, force: true })
	assert.equal(existsSync(fixtureReal), false, 'fixture removed')
}
