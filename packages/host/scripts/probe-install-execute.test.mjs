#!/usr/bin/env node
/**
 * installPrepare must actually run (execution-level, synthetic fixture).
 *
 * installPrepare became async and loads borrow/materialize on
 * demand, and assertReadyStamp moved to src/adapters/runtime/ready-stamp.ts. The existing
 * probe-install-prepare only pins source shape, so this probe executes the real
 * path against a test-owned synthetic Desktop install:
 *   installPrepare -> dynamic materialize -> ready-stamp -> assertReadyStamp
 *
 * Every write must land inside the mkdtemp fixture; no caller- or user-supplied
 * path is ever used as a cleanup root.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { assertReadyStamp } from '../dist/adapters/runtime/ready-stamp.js'
import { installPrepare } from '../dist/adapters/runtime/install-prepare.js'
import { borrowManifestPath, readyStampPath } from '../dist/adapters/runtime/borrow/paths.js'
import { readBorrowManifest } from '../dist/adapters/runtime/borrow/manifest.js'

const ELECTRON_VERSION = '44.11.5'
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-install-exec-'))
const fixtureReal = realpathSync.native(fixture)

function assertOwnTempRoot(dir) {
	const rel = relative(TMP_ROOT, dir)
	assert.ok(rel !== '' && !rel.startsWith('..') && !/^[A-Za-z]:/.test(rel), 'refusing non-temp root: ' + dir)
}
function assertInsideFixture(target, label) {
	const rel = relative(fixtureReal, realpathSync.native(target))
	assert.ok(rel === '' || (!rel.startsWith('..') && !/^[A-Za-z]:/.test(rel)), label + ' escaped the fixture: ' + target)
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

	// Host peer that ensureHostPeers must wire into the fixture plugin root.
	const peer = join(unpacked, '@deepseek-ai', 'dsh-tools')
	mkdirSync(peer, { recursive: true })
	writeFileSync(join(peer, 'package.json'), JSON.stringify({
		name: '@deepseek-ai/dsh-tools',
		version: '0.2.3-alpha.4',
		type: 'module',
		main: './index.js',
	}), 'utf8')
	writeFileSync(join(peer, 'index.js'), 'export function defineTool(x) { return x }\n', 'utf8')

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
	// installPrepare refuses without a compiled CLI handoff entry.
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

try {
	assertOwnTempRoot(fixtureReal)
	const install = join(fixture, 'install')
	const appDir = join(fixture, 'app')
	const localAppData = join(fixture, 'localappdata')
	const pluginRoot = join(fixture, 'plugin')
	for (const dir of [install, appDir, localAppData, pluginRoot]) mkdirSync(dir, { recursive: true })
	writeSyntheticInstall(install)
	writeSyntheticApp(appDir)
	writeFileSync(join(pluginRoot, 'package.json'), JSON.stringify({
		name: 'dsh-ide-fixture',
		type: 'module',
		peerDependencies: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
	}), 'utf8')

	const env = { ...process.env, LOCALAPPDATA: localAppData }
	const primaryRuntime = join(install, 'resources', 'runtime', 'primary-runtime')
	// discoverDsh() reads process.env directly, so the fixture must be visible there.
	setEnv({ DSH_DESKTOP_PRIMARY_RUNTIME_DIR: primaryRuntime, DSH_DESKTOP_DSH_DIR: install })

	// ---- async install actually runs ------------------------------------
	const outcome = await installPrepare({ pluginRoot, appDir, env })
	assert.equal(outcome.ok, true, `installPrepare failed: ${outcome.error}`)
	assert.equal(outcome.stamp.version, 1, 'stamp version')
	assert.equal(outcome.stamp.electronVersion, ELECTRON_VERSION, 'stamp electron version')
	assert.ok(existsSync(readyStampPath(env)), 'ready-stamp written')
	assert.ok(existsSync(borrowManifestPath(env)), 'borrow manifest written')
	assert.ok(readBorrowManifest(env), 'manifest readable through the runtime leaf')

	// ---- hot-path gate accepts the fresh stamp ---------------------------
	const ready = assertReadyStamp({ env })
	assert.equal(ready.ok, true, `assertReadyStamp rejected a fresh stamp: ${ready.error}`)

	// ---- a second apply-time install is idempotent ------------------------
	const reinstalled = await installPrepare({ pluginRoot, appDir, env })
	assert.equal(reinstalled.ok, true, `installPrepare re-run failed: ${reinstalled.error}`)
	assert.equal(assertReadyStamp({ env }).ok, true, 'stamp valid after re-run')

	// ---- isolation: every write stayed inside the fixture ---------------
	for (const target of [readyStampPath(env), borrowManifestPath(env), outcome.stamp.runtimeDir, outcome.stamp.shimIdeCmd]) {
		assertInsideFixture(target, 'write path')
	}
	assertInsideFixture(join(pluginRoot, 'node_modules'), 'host peer wire')

	console.log('OK installPrepare executes: async dynamic materialize -> stamp -> assertReadyStamp -> idempotent re-run')
} finally {
	restoreEnv()
	assertOwnTempRoot(fixtureReal)
	rmSync(fixtureReal, { recursive: true, force: true })
	assert.equal(existsSync(fixtureReal), false, 'fixture removed')
}

