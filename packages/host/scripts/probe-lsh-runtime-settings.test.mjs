#!/usr/bin/env node
/**
 * AO-17 P2 batch 31 — Host-published runtime LSH settings → IDE main watch path probe.
 *
 * Drives the real index.ts apply() against a stub Cordis ctx (same fixture as probe-locale-switch):
 *  1. apply() publishes dsh-ide-runtime-settings.json under the IDE user-data dir (plugin-row field names).
 *  2. settings/document-updated → describe() row changed → document rewritten atomically; cleared keys disappear.
 *  3. The IDE-side parseRuntimeLshSettings() turns the published document into a typed pool patch (idleMinutes→idleMs,
 *     watchdogMs as-is) with `clear` for absent keys, and refuses malformed documents with a typed error.
 *  4. Static assertions: launch.ts stamps DSH_IDE_RUNTIME_SETTINGS; dshMainService watches it and calls reconfigure().
 * Nothing here launches Electron or a language server.
 */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const ELECTRON_VERSION = '44.11.5'
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-runtime-settings-'))
const fixtureReal = realpathSync.native(fixture)

function assertOwnTempRoot(dir) {
	const rel = relative(TMP_ROOT, dir)
	assert.ok(rel !== '' && !rel.startsWith('..') && !/^[A-Za-z]:/.test(rel), 'refusing non-temp root: ' + dir)
}

function writeJson(path, value) { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, JSON.stringify(value, null, '\t') + '\n') }

function writeSyntheticInstall(install) {
	writeFileSync(join(install, 'DeepSeek Harness.exe'), 'MZ-fake-exe')
	writeFileSync(join(install, 'version'), ELECTRON_VERSION + '\n')
	for (const name of ['ffmpeg.dll', 'icudtl.dat', 'resources.pak', 'LICENSE.electron.txt', 'LICENSES.chromium.html']) writeFileSync(join(install, name), 'fake-' + name)
	mkdirSync(join(install, 'locales'), { recursive: true })
	writeFileSync(join(install, 'locales', 'en-US.pak'), 'fake-locale')
	mkdirSync(join(install, 'resources'), { recursive: true })
	for (const name of ['icon.png', 'tray.ico', 'app.asar']) writeFileSync(join(install, 'resources', name), 'fake-' + name)
	const unpacked = join(install, 'resources', 'app.asar.unpacked', 'dsh', 'node_modules')
	mkdirSync(join(unpacked, '@vscode', 'ripgrep-win32-x64', 'bin'), { recursive: true })
	writeFileSync(join(unpacked, '@vscode', 'ripgrep-win32-x64', 'bin', 'rg.exe'), 'fake-rg')
	mkdirSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', 'conpty'), { recursive: true })
	for (const name of ['conpty.node', 'conpty_console_list.node']) writeFileSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', name), 'fake-' + name)
	for (const name of ['conpty.dll', 'OpenConsole.exe']) writeFileSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', 'conpty', name), 'fake-' + name)
	const peers = {
		'dsh-tools': ['export function defineTool(options) { return { ...options } }', 'export default { defineTool }', ''].join('\n'),
		'dsh-subprocess': 'export function spawn() { throw new Error("not used in this probe") }\n',
		'schemastery': ['const z = {', '	object(shape) { return { type: "object", shape, description() { return this } } },', '	string() { return { type: "string", description() { return this } } },',
			'	boolean() { return { type: "boolean", default(v) { this._default = v; return this }, description() { return this } } },',
			'	number() { return { type: "number", min() { return this }, max() { return this }, description() { return this } } },', '}', 'export default z', ''].join('\n'),
	}
	for (const [name, body] of Object.entries(peers)) {
		const dir = join(unpacked, '@deepseek-ai', name)
		mkdirSync(dir, { recursive: true })
		writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@deepseek-ai/' + name, version: name === 'schemastery' ? '3.19.0' : '0.2.3-alpha.4', type: 'module', main: './index.js' }), 'utf8')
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
}

function writeSyntheticApp(appDir) {
	writeFileSync(join(appDir, 'package.json'), JSON.stringify({ name: 'fake-dsh-ide' }))
	mkdirSync(join(appDir, 'out'), { recursive: true })
	writeFileSync(join(appDir, 'out', 'main.js'), '// fake main')
	writeFileSync(join(appDir, 'out', 'cli.js'), '// fake cli')
	writeJson(join(appDir, 'product.json'), { version: '1.0.0-dev.2' })
	writeJson(join(appDir, 'dsh-ide.packaged.json'), { vsCodeVersion: '1.151.1' })
	const pack = join(appDir, 'extensions', 'vscode-language-pack-zh-hans')
	writeJson(join(pack, 'package.json'), { publisher: 'MS-CEINTL', name: 'vscode-language-pack-zh-hans', version: '1.148.0', engines: { vscode: '^1.148.0' }, contributes: { localizations: [{ languageId: 'zh-cn', languageName: 'Chinese' }] } })
	writeJson(join(pack, 'translations', 'main.i18n.json'), { version: '1.0.0', contents: { 'mod/a': { k: '中文' } } })
	writeJson(join(pack, 'langpack-compat.json'), { sourceVersion: '1.148.0', targetVsCodeVersion: '1.151.1', targetProductVersion: '1.0.0-dev.2', coverage: 1, missingKeys: 0, originalKeys: 1 })
}

const savedEnv = {}
function setEnv(patch) { for (const [k, v] of Object.entries(patch)) { savedEnv[k] = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v } }
function restoreEnv() { for (const [k, v] of Object.entries(savedEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }

try {
	assertOwnTempRoot(fixtureReal)
	const install = join(fixture, 'install'), appDir = join(fixture, 'app'), localAppData = join(fixture, 'localappdata'), dshHome = join(fixture, 'dsh-home'), home = join(fixture, 'home'), pluginRoot = join(fixture, 'plugin')
	for (const dir of [install, appDir, localAppData, dshHome, home, pluginRoot]) mkdirSync(dir, { recursive: true })
	writeSyntheticInstall(install)
	writeSyntheticApp(appDir)
	const sourceRoot = join(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
	cpSync(join(sourceRoot, 'package.json'), join(pluginRoot, 'package.json'))
	cpSync(join(sourceRoot, 'src'), join(pluginRoot, 'src'), { recursive: true })
	setEnv({ DSH_HOME: dshHome, LOCALAPPDATA: localAppData, USERPROFILE: home, HOME: home, DSH_DESKTOP_PRIMARY_RUNTIME_DIR: join(install, 'resources', 'runtime', 'primary-runtime'), DSH_DESKTOP_DSH_DIR: install })

	// ---- stub Cordis ctx with real event dispatch (same shape as probe-locale-switch) ----
	const handlers = new Map()
	const routes = [], policies = [], contexts = [], toolRegistrations = []
	const authRegistrations = [], authWithdrawals = []
	const connection = { disposed: false, createPeer(options) { return { id: 'peer-1', principal: options?.principal ?? { kind: 'editor' }, signal: { aborted: false, addEventListener() {} }, dispose: async () => {} } }, authentication: { register() { return async () => {} } } }
	let preference = 'en'
	let lshRow = { lshIdleMinutes: 5, lshMaxServers: 3 }
	const describeRows = () => [
		{ ns: 'locale', value: { preference }, revision: 1 },
		{ ns: 'dsh-ide', value: { ...lshRow }, revision: 1 },
	]
	const services = {
		settings: { describe: describeRows },
		webServer: { port: 45999, register(route) { routes.push(route); return () => { const i = routes.indexOf(route); if (i >= 0) routes.splice(i, 1) } } },
		connection,
		'connection.authentication': connection.authentication,
		remoteAccess: { registerPolicy(name, policy) { policies.push({ name, policy }); return () => { const i = policies.findIndex((row) => row.policy === policy); if (i >= 0) policies.splice(i, 1) } } },
		typert: { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] },
		sessions: { list: () => [] },
		workspaceRegistry: { list: () => [] },
		tools: { register(tool) { toolRegistrations.push(tool); return () => { const i = toolRegistrations.indexOf(tool); if (i >= 0) toolRegistrations.splice(i, 1) } } },
		systemPrompt: { context(descriptor) { contexts.push(descriptor); return () => { const i = contexts.indexOf(descriptor); if (i >= 0) contexts.splice(i, 1) } } },
	}
	const disposers = []
	function makeScope() {
		const scope = {
			effect(factory) { const dispose = factory(); if (typeof dispose === 'function') disposers.push(dispose); return dispose },
			on(event, fn) { const set = handlers.get(event) ?? new Set(); set.add(fn); handlers.set(event, set); return () => set.delete(fn) },
			get(name) { return services[name] },
			dispose() {},
		}
		scope.scope = scope
		return scope
	}
	const ctx = makeScope()
	for (const [name, service] of Object.entries(services)) ctx[name] = service
	ctx.inject = (deps, callback) => { const scope = makeScope(); for (const dep of deps) scope[dep] = services[dep]; callback(scope); return () => {} }
	const emit = (event, ...args) => { for (const fn of [...(handlers.get(event) ?? [])]) fn(...args) }

	const { ensureHostPeers } = await import(pathToFileURL(join(pluginRoot, 'src/adapters/runtime/host-peers.ts')).href)
	const wired = ensureHostPeers({ pluginRoot, env: process.env })
	assert.equal(wired.ok, true, 'host peers wired before import: ' + wired.error)
	const entry = await import(pathToFileURL(join(pluginRoot, 'src', 'index.ts')).href)
	entry.apply(ctx, { appDir })

	const traceFile = join(dshHome, 'dsh-ide-trace.log')
	const userDataDir = join(localAppData, 'dsh-ide', 'vscode-data')
	const docFile = join(userDataDir, 'dsh-ide-runtime-settings.json')
	for (let i = 0; i < 100 && !existsSync(docFile); i += 1) await new Promise((r) => setTimeout(r, 50))
	assert.ok(existsSync(docFile), 'apply() publishes runtime settings document: ' + (existsSync(traceFile) ? readFileSync(traceFile, 'utf8').split('\n').slice(-6).join('\n') : 'no trace'))
	const doc1 = JSON.parse(readFileSync(docFile, 'utf8'))
	assert.equal(doc1.version, 1)
	assert.equal(doc1.lsh.idleMinutes, 5, 'idle minutes from the plugin row')
	assert.equal(doc1.lsh.maxServers, 3)
	assert.equal(typeof doc1.lsh.languages, 'undefined', 'absent row fields are absent from the document')

	// ---- Host-side rewrite on a settings change (cleared fields leave the document) ----
	lshRow = { lshIdleMinutes: 2, lshWatchdogMs: 1200, lshLanguages: '[{"languageId":"lua","extensions":[".lua"],"script":"lua-ls.js"}]' }
	emit('settings/document-updated', 'dsh-ide', 2)
	await new Promise((r) => setTimeout(r, 150))
	const doc2 = JSON.parse(readFileSync(docFile, 'utf8'))
	assert.equal(doc2.lsh.idleMinutes, 2, 'rewritten idle minutes')
	assert.equal(doc2.lsh.watchdogMs, 1200)
	assert.equal(doc2.lsh.maxServers, undefined, 'cleared maxServers leaves the document (IDE resets it)')
	assert.match(doc2.lsh.languages, /lua-ls\.js/)
	assert.ok(!existsSync(docFile + '.' + process.pid + '.tmp'), 'atomic rename leaves no temp file behind')
	console.log('OK ao17-p2 batch31 host publish: apply() writes dsh-ide-runtime-settings.json with plugin-row field names; settings/document-updated rewrites atomically and drops cleared keys')

	// ---- IDE side: parse the Host-published document ----
	const { parseRuntimeLshSettings } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
	const parsed = parseRuntimeLshSettings(readFileSync(docFile, 'utf8'))
	assert.equal(parsed.ok, true, 'published document parses: ' + parsed.error)
	assert.equal(parsed.patch.idleMs, 2 * 60000, 'idleMinutes → idleMs')
	assert.equal(parsed.patch.watchdogMs, 1200, 'watchdogMs stays in ms')
	assert.deepEqual(parsed.clear, ['maxServers', 'startupTimeoutMs', 'diagnosticQuietMs', 'diagnosticMaxMs'], 'absent keys become reset-to-default markers')
	assert.equal(parsed.languages?.length, 1); assert.equal(parsed.languages[0].languageId, 'lua')
	const full = parseRuntimeLshSettings(JSON.stringify({ version: 1, lsh: { idleMs: 45000, maxServers: 4, startupTimeoutMs: 3000, watchdogMs: 900 } }))
	assert.equal(full.ok, true); assert.deepEqual(full.patch, { idleMs: 45000, maxServers: 4, startupTimeoutMs: 3000, watchdogMs: 900 }); assert.deepEqual(full.clear, ['diagnosticQuietMs', 'diagnosticMaxMs'])
	const bad = parseRuntimeLshSettings('{"lsh":{"idleMinutes":-1}}')
	assert.equal(bad.ok, false); assert.match(bad.error, /idleMinutes must be a positive finite number/)
	const empty = parseRuntimeLshSettings('')
	assert.equal(empty.ok, false); assert.match(empty.error, /empty/)
	const cleared = parseRuntimeLshSettings('{"version":1,"lsh":{}}')
	assert.equal(cleared.ok, true, 'empty lsh block is valid: resets every pool limit to built-in defaults')
	assert.equal(cleared.patch.idleMs, undefined); assert.deepEqual(cleared.clear, ['idleMs', 'maxServers', 'startupTimeoutMs', 'watchdogMs', 'diagnosticQuietMs', 'diagnosticMaxMs'])
	console.log('OK ao17-p2 batch31 IDE parse: published document → typed patch (idleMinutes→idleMs, watchdogMs as-is) + clear markers; malformed/empty documents refused with typed errors')

	// ---- batch36: diagnostics budget row fields travel Host → document → IDE patch ----
	lshRow = { lshDiagnosticQuietMs: 90, lshDiagnosticMaxMs: 4000 }
	emit('settings/document-updated', 'dsh-ide', 3)
	await new Promise((r) => setTimeout(r, 150))
	const doc36 = JSON.parse(readFileSync(docFile, 'utf8'))
	assert.equal(doc36.lsh.diagnosticQuietMs, 90, 'diagnosticQuietMs published from the plugin row')
	assert.equal(doc36.lsh.diagnosticMaxMs, 4000, 'diagnosticMaxMs published from the plugin row')
	const parsed36 = parseRuntimeLshSettings(readFileSync(docFile, 'utf8'))
	assert.equal(parsed36.ok, true); assert.equal(parsed36.patch.diagnosticQuietMs, 90); assert.equal(parsed36.patch.diagnosticMaxMs, 4000)
	assert.equal(parsed36.clear.includes('diagnosticQuietMs'), false)
	console.log('OK ao17-p2 batch36 diagnostics budget document: lshDiagnosticQuietMs/lshDiagnosticMaxMs published by the Host row and parsed into the typed runtime patch')

	// ---- static wiring: launch stamps the path; main watches it and reconfigures the live pool ----
	const launchSrc = readFileSync(join(sourceRoot, 'src', 'adapters', 'runtime', 'launch.ts'), 'utf8')
	assert.match(launchSrc, /env\.DSH_IDE_RUNTIME_SETTINGS = runtimeSettingsPath\(dataDir\)/, 'launcher stamps the runtime settings path into the IDE env')
	const mainSrc = readFileSync(join(sourceRoot, '..', '..', 'dsh', 'workbench-overlays', 'new-files', 'src', 'vs', 'platform', 'dsh', 'electron-main', 'dshMainService.ts'), 'utf8')
	assert.match(mainSrc, /watchRuntimeLshSettings\(\)/, 'main starts the runtime settings watch')
	assert.match(mainSrc, /readFileSync\(file, 'utf8'\)/, 'the watch reads the published document')
	assert.match(mainSrc, /this\.lshHostInstance\.reconfigure\(limits\)/, 'limits go to the live pool reconfigure()')
	assert.match(mainSrc, /this\.lshCustomTable = parsed\.languages/, 'languages replace the live LSP table in place')
	assert.match(mainSrc, /unwatchFile\(file\)/, 'watch is removed on quit')
	console.log('OK ao17-p2 batch31 wiring: launch.ts stamps DSH_IDE_RUNTIME_SETTINGS; dshMainService watches it (readFileSync + reconfigure + lshCustomTable + unwatchFile)')

	// ---- unload: settings listener removed ----
	for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose()
	lshRow = { lshIdleMinutes: 9 }
	const before = readFileSync(docFile, 'utf8')
	emit('settings/document-updated', 'dsh-ide', 3)
	await new Promise((r) => setTimeout(r, 100))
	assert.equal(readFileSync(docFile, 'utf8'), before, 'listener removed on unload: no rewrite after dispose')
	console.log('OK ao17-p2 batch31 unload: settings/document-updated listener removed on dispose')
} finally {
	restoreEnv()
	try { rmSync(fixture, { recursive: true, force: true }) } catch { /* temp cleanup best effort */ }
}