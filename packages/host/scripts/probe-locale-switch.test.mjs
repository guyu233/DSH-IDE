#!/usr/bin/env node
/**
 * AO-16 — settings/document-updated → locale mirror refresh wiring probe.
 *
 * Drives the real index.ts apply() against a stub Cordis ctx whose on() records
 * handlers. The stub settings service exposes a mutable locale.preference;
 * emitting settings/document-updated('locale') must re-seed languagepacks.json
 * into the fixture's userDataDir and trace the new preference/IDE locale.
 * Unload must remove the listener.
 */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const ELECTRON_VERSION = '44.11.5'
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-locale-switch-'))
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
		'schemastery': ['const z = {', '\tobject(shape) { return { type: "object", shape, description() { return this } } },', '\tstring() { return { type: "string", description() { return this } } },', '\tboolean() { return { type: "boolean", default(v) { this._default = v; return this }, description() { return this } } },',
			'\tnumber() { return { type: "number", min() { return this }, max() { return this }, description() { return this } } },', '}', 'export default z', ''].join('\n'),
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
	mkdirSync(join(install, 'resources', 'runtime', 'cli', 'bin'), { recursive: true })
}

function writeSyntheticApp(appDir) {
	writeFileSync(join(appDir, 'package.json'), JSON.stringify({ name: 'fake-dsh-ide' }))
	mkdirSync(join(appDir, 'out'), { recursive: true })
	writeFileSync(join(appDir, 'out', 'main.js'), '// fake main')
	writeFileSync(join(appDir, 'out', 'cli.js'), '// fake cli')
	writeJson(join(appDir, 'product.json'), { version: '1.0.0-dev.2' })
	writeJson(join(appDir, 'dsh-ide.packaged.json'), { vsCodeVersion: '1.151.1' })
	const pack = join(appDir, 'extensions', 'vscode-language-pack-zh-hans')
	writeJson(join(pack, 'package.json'), { publisher: 'MS-CEINTL', name: 'vscode-language-pack-zh-hans', version: '1.148.0', engines: { vscode: '^1.148.0' }, contributes: { localizations: [{ languageId: 'zh-cn', languageName: 'Chinese Simplified', localizedLanguageName: '中文(简体)', translations: [{ id: 'vscode', path: './translations/main.i18n.json' }] }] } })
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
	mkdirSync(join(pluginRoot, 'scripts'), { recursive: true })
	cpSync(join(sourceRoot, 'scripts', 'dsh-ide-open.mjs'), join(pluginRoot, 'scripts', 'dsh-ide-open.mjs'))
	setEnv({ DSH_HOME: dshHome, LOCALAPPDATA: localAppData, USERPROFILE: home, HOME: home, DSH_DESKTOP_PRIMARY_RUNTIME_DIR: join(install, 'resources', 'runtime', 'primary-runtime'), DSH_DESKTOP_DSH_DIR: install })

	// ---- stub Cordis ctx with real event dispatch ----
	const handlers = new Map()
	const routes = [], policies = [], contexts = [], toolRegistrations = []
	const authRegistrations = [], authWithdrawals = []
	const originalRegister = function register(provider) { authRegistrations.push(provider); return async () => { authWithdrawals.push(provider) } }
	const connection = { disposed: false, createPeer(options) { return { id: 'peer-1', principal: options?.principal ?? { kind: 'editor' }, signal: { aborted: false, addEventListener() {} }, dispose: async () => {} } }, authentication: { register: originalRegister } }
	let preference
	const services = {
		settings: { describe: () => [{ ns: 'locale', value: { preference }, revision: 1 }] },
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
	const packsFile = join(userDataDir, 'languagepacks.json')
	for (let i = 0; i < 100 && !existsSync(packsFile); i += 1) await new Promise((r) => setTimeout(r, 50))
	assert.ok(existsSync(packsFile), 'installPrepare seeded languagepacks.json: ' + (existsSync(traceFile) ? readFileSync(traceFile, 'utf8').split('\n').slice(-6).join('\n') : 'no trace'))
	const seeded = JSON.parse(readFileSync(packsFile, 'utf8'))
	assert.ok(seeded['zh-cn'], 'zh-cn seeded from staged pack: ' + Object.keys(seeded))
	assert.ok(handlers.get('settings/document-updated')?.size >= 1, 'settings/document-updated listener registered')

	// ---- switch preference: en → zh ----
	preference = 'zh'
	emit('settings/document-updated', 'locale', 2)
	await new Promise((r) => setTimeout(r, 300))
	const traceText = readFileSync(traceFile, 'utf8')
	assert.match(traceText, /locale preference changed to zh ide=zh-cn/, 'trace records preference change and mapped IDE locale')
	assert.match(traceText, /locale mirror refresh ok=true seeded=/, 'trace records languagepacks.json refresh')

	// unrelated namespace and same preference are ignored
	preference = 'ja'
	emit('settings/document-updated', 'other-namespace', 3)
	await new Promise((r) => setTimeout(r, 100))
	assert.doesNotMatch(readFileSync(traceFile, 'utf8'), /locale preference changed to ja/, 'other namespaces do not trigger locale refresh')

	// ---- unload: listener removed ----
	for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose()
	preference = 'ja'
	emit('settings/document-updated', 'locale', 4)
	await new Promise((r) => setTimeout(r, 150))
	assert.doesNotMatch(readFileSync(traceFile, 'utf8'), /locale preference changed to ja/, 'listener removed on unload')

	console.log('OK locale switch: settings/document-updated(locale) → traced preference→IDE map + mirror refresh; other namespaces ignored; unload removes listener')
} finally {
	restoreEnv()
	try { rmSync(fixture, { recursive: true, force: true }) } catch { /* temp cleanup best effort */ }
}
