#!/usr/bin/env node
/**
 * Borrow layer: catalog + materialize against a TEST-OWNED synthetic Desktop install.
 *
 * The probe never writes the real user profile. It creates a fresh temp fixture
 * (canonical absolute path created by mkdtemp under os.tmpdir()) that owns the
 * synthetic Desktop install, the compiled appDir and the borrow state root
 * (LOCALAPPDATA). Every write the borrow layer performs must land inside that
 * fixture, and the fixture is removed at the end. No caller- or user-supplied
 * path is ever used as a cleanup root.
 *
 * Run: node --test packages/host/scripts/probe-borrow.test.mjs
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { LINK_INTO_APP, PATH_ONLY, PRUNE_AFTER_BORROW } from '../src/adapters/runtime/borrow/catalog.ts'
import { discoverDsh, setRegistryDiscoveryForProbe } from '../src/adapters/runtime/borrow/discover.ts'
import { materializeBorrow } from '../src/adapters/runtime/borrow/materialize.ts'

// R2: the native registry probe returns the real machine's Desktop; probe uses env candidates only.
setRegistryDiscoveryForProbe(() => null)
import { readBorrowManifest } from '../src/adapters/runtime/borrow/manifest.ts'
import { borrowManifestPath } from '../src/adapters/runtime/borrow/paths.ts'
import { isAppDir, resolveAppDir } from '../src/adapters/runtime/app-dir.ts'

const ELECTRON_VERSION = '44.11.5'

// ---- catalog shape (unchanged coverage) -----------------------------------
assert.ok(LINK_INTO_APP.some((x) => x.id === 'ripgrep'))
assert.ok(LINK_INTO_APP.some((x) => x.id === 'node-pty:OpenConsole.exe'))
const conptyDll = LINK_INTO_APP.find((x) => x.id === 'node-pty:conpty.dll')
const openConsole = LINK_INTO_APP.find((x) => x.id === 'node-pty:OpenConsole.exe')
assert.deepEqual(conptyDll?.to, ['node_modules', 'node-pty', 'build', 'Release', 'conpty', 'conpty.dll'])
assert.deepEqual(openConsole?.to, ['node_modules', 'node-pty', 'build', 'Release', 'conpty', 'OpenConsole.exe'])
assert.ok(PATH_ONLY.some((x) => x.id === 'node'))
assert.ok(PRUNE_AFTER_BORROW.some((x) => x.when === 'ripgrep'))

// ---- synthetic fixture owned by this test --------------------------------
const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-borrow-probe-'))
const fixtureReal = realpathSync.native(fixture)

/** Only a canonical path inside os.tmpdir() may be treated as this test's root. */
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
	for (const name of ['conpty.node', 'conpty_console_list.node']) writeFileSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', name), 'fake-' + name)
	for (const name of ['conpty.dll', 'OpenConsole.exe']) writeFileSync(join(unpacked, 'node-pty', 'prebuilds', 'win32-x64', 'conpty', name), 'fake-' + name)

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
	mkdirSync(join(appDir, 'node_modules', '@vscode', 'ripgrep-universal', 'bin', 'win32-x64'), { recursive: true })
	mkdirSync(join(appDir, 'node_modules', 'node-pty', 'build', 'Release', 'conpty'), { recursive: true })
}

try {
	assertOwnTempRoot(fixtureReal)
	const install = join(fixture, 'install')
	const appDir = join(fixture, 'app')
	const localAppData = join(fixture, 'localappdata')
	for (const dir of [install, appDir, localAppData]) mkdirSync(dir, { recursive: true })
	writeSyntheticInstall(install)
	writeSyntheticApp(appDir)

	// ---- discovery: real discoverDsh()/resolveAppDir() against this same fixture (task-46) ----
	const withEnv = (patch, fn) => {
		const saved = {}
		for (const k of Object.keys(patch)) { saved[k] = process.env[k]; if (patch[k] === undefined) delete process.env[k]; else process.env[k] = patch[k] }
		try { return fn() } finally { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } }
	}
	const appDir2 = join(fixture, 'app2'); mkdirSync(appDir2, { recursive: true }); writeSyntheticApp(appDir2)
	const pluginWithApp = join(fixture, 'plugin-with-app'); mkdirSync(join(pluginWithApp, 'app'), { recursive: true }); writeSyntheticApp(join(pluginWithApp, 'app'))

	const nested = join(install, 'resources', 'runtime', 'primary-runtime')
	const found = withEnv({ DSH_DESKTOP_PRIMARY_RUNTIME_DIR: nested, DSH_DESKTOP_DSH_DIR: join(fixture, 'nope') }, () => discoverDsh())
	assert.equal(found.root, install, 'discoverDsh resolves the synthetic install root (walk-up)')
	assert.equal(found.version, ELECTRON_VERSION, 'discoverDsh reads the fixture version file')
	assert.equal(found.source, 'env:DSH_DESKTOP_PRIMARY_RUNTIME_DIR', 'primary env has priority over dsh_dir')

	const fakeReg = join(fixture, 'fakereg'); mkdirSync(fakeReg, { recursive: true }); writeFileSync(join(fakeReg, 'reg.cmd'), '@echo off\r\nexit /b 1\r\n')
	const none = withEnv({ DSH_DESKTOP_PRIMARY_RUNTIME_DIR: undefined, DSH_DESKTOP_DSH_DIR: undefined, LOCALAPPDATA: localAppData, PATH: fakeReg }, () => discoverDsh())
	assert.equal(none.root, null, 'missing candidates must not fabricate an install root')
	assert.equal(none.source, null, 'missing candidates report no source')

	// WI-042 包内携带: pluginRoot/app is primary; machine-local
	// (%LOCALAPPDATA%/dsh-ide/app + ready-stamp.appDir) remain fallbacks.
	// Every env here MUST pin LOCALAPPDATA to the fixture,
	// otherwise resolveAppDir reads this machine's real ready-stamp and the
	// "no app dir" assertions become order-dependent on the developer's host.
	const isolated = { LOCALAPPDATA: localAppData }
	assert.equal(resolveAppDir({ configured: appDir, pluginRoot: pluginWithApp, env: { ...isolated, DSH_IDE_APP_DIR: appDir2 } }), appDir, 'configured wins')
	assert.equal(resolveAppDir({ pluginRoot: pluginWithApp, env: { ...isolated, DSH_IDE_APP_DIR: appDir2 } }), appDir2, 'env wins over pluginRoot/app')
	assert.equal(resolveAppDir({ pluginRoot: pluginWithApp, env: isolated }), join(pluginWithApp, 'app'), 'pluginRoot/app fallback')
	const pluginNoApp = join(fixture, 'plugin-noapp'); mkdirSync(join(pluginNoApp, 'app'), { recursive: true })
	assert.equal(isAppDir(join(pluginNoApp, 'app')), false, 'isAppDir rejects an incomplete app dir')
	assert.equal(resolveAppDir({ pluginRoot: pluginNoApp, env: isolated }), null, 'resolveAppDir must not invent a compiled app dir')

	const env = { ...process.env, LOCALAPPDATA: localAppData }
	const manifest = materializeBorrow({ root: install, version: ELECTRON_VERSION, appDir, env })

	// ---- core borrow behaviour (unchanged assertions) --------------------
	assert.equal(manifest.dshRoot, install)
	assert.ok(existsSync(manifest.runtimeDir), 'electron runtime dir')
	assert.ok(existsSync(join(manifest.runtimeDir, 'DeepSeek Harness.exe')), 'borrowed electron exe')
	assert.ok(existsSync(borrowManifestPath(env)), 'manifest file written')
	assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_NODE || manifest.paths.find((row) => row.id === 'node'), 'node path row')
	assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_SHIM_BIN, 'shim bin env')
	assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_DSH_CLI_BIN, 'dsh cli bin env')
	assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_UNPACKED, 'unpacked root env')
	assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_VERSIONS_JSON, 'versions.json env')
	assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_RUNTIME_JSON, 'runtime.json env')
	assert.ok(manifest.desktopToolchain?.runtime?.desktopVersion || manifest.desktopToolchain?.versions?.node, 'desktop toolchain summary')
	assert.ok(existsSync(join(manifest.envOverlay.DSH_IDE_BORROWED_SHIM_BIN, 'node.cmd')), 'node.cmd shim')
	assert.ok(existsSync(join(manifest.envOverlay.DSH_IDE_BORROWED_SHIM_BIN, 'pnpm.cmd')), 'pnpm.cmd shim')
	assert.ok(existsSync(join(manifest.envOverlay.DSH_IDE_BORROWED_SHIM_BIN, 'dsh-ide.cmd')), 'dsh-ide.cmd shim')
	if (manifest.envOverlay.DSH_IDE_BORROWED_GIT) {
		assert.ok(existsSync(manifest.envOverlay.DSH_IDE_BORROWED_GIT), 'system git path')
		assert.ok(existsSync(join(manifest.envOverlay.DSH_IDE_BORROWED_SHIM_BIN, 'git.cmd')), 'git.cmd shim')
	} else {
		console.log('SKIP DSH_IDE_BORROWED_GIT: system git not on PATH')
	}
	assert.ok(existsSync(join(manifest.runtimeDir, 'LICENSE.electron.txt')), 'license hardlink')
	assert.ok(existsSync(join(manifest.runtimeDir, 'resources', 'icon.png')), 'runtime icon')

	const ripgrep = manifest.linked.find((row) => row.id === 'ripgrep')
	assert.ok(ripgrep, 'ripgrep borrow row')
	assert.ok(['hardlink', 'present'].includes(ripgrep.action), 'ripgrep action=' + ripgrep.action + ' (copy degradation removed)')

	const reloaded = readBorrowManifest(env)
	assert.equal(reloaded?.electronVersion, ELECTRON_VERSION)

	// ---- isolation: the explicit env owns every write destination --------
	const stateRoot = join(localAppData, 'dsh-ide')
	assert.equal(manifest.stateRoot, stateRoot, 'manifest.stateRoot must equal <env>/dsh-ide')
	assert.equal(manifest.runtimeDir, join(stateRoot, 'runtime', ELECTRON_VERSION), 'runtime dir under same stateRoot')
	assert.equal(manifest.shims.dir, join(stateRoot, 'bin'), 'shim bin under same stateRoot')
	assert.equal(manifest.manifestFile, join(stateRoot, 'borrow-manifest.json'), 'manifest file under same stateRoot')
	for (const target of [manifest.manifestFile, manifest.runtimeDir, manifest.shims.dir]) assertInsideFixture(target, 'write path')

	console.log(
		'OK borrow materialize (synthetic fixture) root=' + install + ' electron=' + ELECTRON_VERSION +
			' linked=' + manifest.linked.length + ' pruned=' + manifest.pruned.filter((row) => row.action === 'deleted').length +
			' fixture=' + fixtureReal,
	);
	console.log('OK borrow probe wrote only inside its own temp fixture');
} finally {
	// Cleanup ONLY the mkdtemp root this run created; never a caller-supplied path.
	assertOwnTempRoot(fixtureReal)
	rmSync(fixtureReal, { recursive: true, force: true })
	assert.equal(existsSync(fixtureReal), false, 'fixture removed')
}
