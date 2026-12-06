#!/usr/bin/env node
/**
 * Borrow layer: catalog + materialize against a real Desktop install when present.
 * Missing compiled appDir is an explicit skip (resolveAppDir returns null — no fake root).
 */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	LINK_INTO_APP,
	PATH_ONLY,
	PRUNE_AFTER_BORROW,
	borrowManifestPath,
	discoverDsh,
	materializeBorrow,
	readBorrowManifest,
} from '../launch/borrow/index.mjs'
import { resolveAppDir } from '../launch/app-dir.mjs'

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

assert.ok(LINK_INTO_APP.some((x) => x.id === 'ripgrep'))
assert.ok(LINK_INTO_APP.some((x) => x.id === 'node-pty:OpenConsole.exe'))
const conptyDll = LINK_INTO_APP.find((x) => x.id === 'node-pty:conpty.dll')
const openConsole = LINK_INTO_APP.find((x) => x.id === 'node-pty:OpenConsole.exe')
assert.deepEqual(conptyDll?.to, ['node_modules', 'node-pty', 'build', 'Release', 'conpty', 'conpty.dll'])
assert.deepEqual(openConsole?.to, ['node_modules', 'node-pty', 'build', 'Release', 'conpty', 'OpenConsole.exe'])
assert.ok(PATH_ONLY.some((x) => x.id === 'node'))
assert.ok(PRUNE_AFTER_BORROW.some((x) => x.when === 'ripgrep'))

const found = discoverDsh()
const appDir = resolveAppDir({ pluginRoot })
if (!appDir) {
	console.log('EXPOSED: resolveAppDir=null (no package.json+out/main.js under candidates — compile out/ or set DSH_IDE_APP_DIR)')
	console.log('OK borrow catalog shape (appDir fail-closed)')
	process.exit(0)
}

if (!found.root) {
	console.log('SKIP borrow materialize: DSH Desktop install not found')
	console.log('OK borrow catalog shape')
	process.exit(0)
}

const manifest = materializeBorrow({
	root: found.root,
	version: found.version,
	appDir,
})

assert.equal(manifest.dshRoot, found.root)
assert.ok(existsSync(manifest.runtimeDir), 'electron runtime dir')
assert.ok(existsSync(join(manifest.runtimeDir, 'DeepSeek Harness.exe')), 'borrowed electron exe')
assert.ok(existsSync(borrowManifestPath()), 'manifest file written')
assert.ok(manifest.envOverlay.DSH_IDE_BORROWED_NODE || manifest.paths.find((p) => p.id === 'node'), 'node path row')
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
assert.ok(
	['hardlink', 'present'].includes(ripgrep.action),
	`ripgrep action=${ripgrep.action} (copy degradation removed)`,
)

const reloaded = readBorrowManifest()
assert.equal(reloaded?.electronVersion, found.version)

console.log(
	`OK borrow materialize root=${found.root} electron=${found.version} linked=${manifest.linked.length} pruned=${manifest.pruned.filter((p) => p.action === 'deleted').length}`,
)
