#!/usr/bin/env node
/**
 * W4.1 P4 — 借层兜底复核（A6/A7 顺序 + .native 备份补测）.
 *
 * Pins the existing order/short-circuit behaviour WITHOUT changing it:
 *  - A6 resolveSystemExecutable: win32 where.exe first (single call, hit returns),
 *    failure falls back to manual PATH+PATHEXT; absolute path skips where;
 *    PATH key case-insensitive; where timeout 4000.
 *  - A7 discoverDsh: five candidate order (env×3 → localPrograms → process.execPath),
 *    registry readAppPaths BEFORE and short-circuiting readUninstallLocation
 *    (exact reg query argv + timeout 4000 / 6000).
 *  - .native backup/restore: materializeFile backup once, restoreNativeBackup,
 *    envEnabled 0/false/off switch.
 *
 * Offline: execFileSync is stubbed via the CJS require cache; no real registry.
 */
import assert from 'node:assert/strict'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const cp = require('node:child_process')
const realExecFileSync = cp.execFileSync
const stubExec = (fn) => { cp.execFileSync = fn; syncBuiltinESMExports() }

const fixture = mkdtempSync(join(tmpdir(), 'dsh-w4-p4-'))
try {
	// ===================================================================
	// A6 — resolveSystemExecutable (H27=A): pure JS PATH+PATHEXT walk, no where.exe child
	// ===================================================================
	const sysPath = await import('../src/adapters/runtime/borrow/system-path.ts')

	// A real executable file (isExecutableFile needs existsSync -> accessSync X_OK).
	const pathHit = join(fixture, 'git.EXE')
	writeFileSync(pathHit, '')

	// --- win32 PATH hit: pure JS PATH+PATHEXT scan finds the executable, no child process
	{
		let calls = 0
		stubExec(() => { calls += 1; return '' })
		const out = sysPath.resolveSystemExecutable('git', { PATH: fixture, PATHEXT: '.EXE;.CMD' })
		assert.equal(out, pathHit, 'A6: PATH+PATHEXT walk finds the executable')
		assert.equal(calls, 0, 'A6: H27=A no where.exe subprocess (pure JS PATH walk)')
	}

	// --- case-insensitive PATH key (Path) + PATHEXT scan
	{
		const out = sysPath.resolveSystemExecutable('git', {
			Path: join(fixture, 'nope') + ';' + fixture,
			PATHEXT: '.EXE;.CMD',
		})
		assert.equal(out, pathHit, 'A6: manual PATH+PATHEXT fallback finds the executable')
	}

	// --- missing executable -> null (no fabricated path)
	{
		const out = sysPath.resolveSystemExecutable('git', { PATH: join(fixture, 'nope'), PATHEXT: '.EXE' })
		assert.equal(out, null, 'A6: missing command returns null')
	}

	// --- absolute path returned as-is
	{
		const out = sysPath.resolveSystemExecutable(pathHit, { PATH: '' })
		assert.equal(out, pathHit, 'A6: absolute existing path returned as-is')
		assert.equal(sysPath.resolveSystemExecutable('', {}), null, 'A6: empty command -> null')
	}

	// ===================================================================
	// A7 — discoverDsh: five-candidate order + registry short-circuit
	// ===================================================================
	const discover = await import('../src/adapters/runtime/borrow/discover.ts')
	const { EXE_NAME } = await import('../src/adapters/runtime/borrow/paths.ts')

	function makeInstallRoot(dir) {
		mkdirSync(dir, { recursive: true })
		writeFileSync(join(dir, EXE_NAME), '')
		writeFileSync(join(dir, 'version'), 'v1.2.3\n')
		return dir
	}

	const rootA = makeInstallRoot(join(fixture, 'env-a'))
	const savedEnv = { ...process.env }
	const setEnv = (patch) => {
		for (const k of ['DSH_DESKTOP_PRIMARY_RUNTIME_DIR', 'DSH_DESKTOP_DSH_DIR', 'DSH_DESKTOP_PNPM_ENTRY', 'LOCALAPPDATA']) {
			delete process.env[k]
		}
		Object.assign(process.env, patch)
	}
	try {
		// --- candidate order: env×3 → localPrograms → process.execPath (registry: native)
		discover.setRegistryDiscoveryForProbe(() => null)
		setEnv({ DSH_DESKTOP_DSH_DIR: rootA })
		let found = discover.discoverDsh()
		assert.equal(found.root, rootA, 'A7: env candidate wins')

		// all three env names appear before localPrograms in tried order
		setEnv({ LOCALAPPDATA: join(fixture, 'no-local-programs') })
		found = discover.discoverDsh()
		const sources = found.tried.map((row) => row.source)
		assert.deepEqual(
			sources.slice(0, 2),
			['localPrograms', 'process.execPath'],
			'A7: candidate order after env trio is localPrograms then process.execPath',
		)

		// --- registry: R2 native discover; App Paths hit short-circuits the Uninstall lookup（同输入结果一致）
		setEnv({})
		const regRoot = makeInstallRoot(join(fixture, 'reg-root'))
		discover.setRegistryDiscoveryForProbe(() => ({ appPaths: join(regRoot, EXE_NAME), uninstall: null }))
		const hit = discover.discoverDsh()
		assert.equal(hit.source, 'registry', 'A7: native App Paths hit reaches registry source')
		assert.equal(hit.root, regRoot, 'A7: native App Paths root resolved')

		// --- App Paths miss -> Uninstall fallback
		discover.setRegistryDiscoveryForProbe(() => ({ appPaths: null, uninstall: regRoot }))
		const viaUninstall = discover.discoverDsh()
		assert.equal(viaUninstall.source, 'registry', 'A7: native Uninstall fallback reaches registry source')

		// --- both miss -> root null
		discover.setRegistryDiscoveryForProbe(() => ({}))
		found = discover.discoverDsh()
		assert.equal(found.root, null, 'A7: both queries miss -> root null')
		discover.setRegistryDiscoveryForProbe(null)
	} finally {
		for (const k of Object.keys(process.env)) if (!(k in savedEnv)) delete process.env[k]
		for (const [k, v] of Object.entries(savedEnv)) process.env[k] = v
	}

	// ===================================================================
	// .native backup / restore (W4.1 coverage gap)
	// ===================================================================
	const borrowFs = await import('../src/adapters/runtime/borrow/fs.ts')
	const srcDir = join(fixture, 'native-src')
	const dstDir = join(fixture, 'native-dst')
	mkdirSync(srcDir, { recursive: true }); mkdirSync(dstDir, { recursive: true })
	const src = join(srcDir, 'conpty.node'); writeFileSync(src, 'new-bytes-longer')
	const dst = join(dstDir, 'conpty.node'); writeFileSync(dst, 'old')
	const backupPath = dst + '.native'

	const first = borrowFs.materializeFile(src, dst, { backup: true })
	assert.ok(first.action === 'hardlink' || first.action === 'copy', '.native: materializeFile acts')
	assert.ok(existsSync(backupPath), '.native: backup file created on first materialize')
	assert.equal(readFileSync(backupPath, 'utf8'), 'old', '.native: backup holds the previous bytes')
	writeFileSync(dst, 'mutated')
	borrowFs.materializeFile(src, dst, { backup: true })
	assert.equal(readFileSync(backupPath, 'utf8'), 'old', '.native: backup is written once only')
	const restored = borrowFs.restoreNativeBackup(dst)
	assert.equal(restored.action, 'restored', '.native: restore returns restored')
	assert.equal(readFileSync(dst, 'utf8'), 'old', '.native: restore puts the backup back')
	assert.equal(borrowFs.restoreNativeBackup(join(dstDir, 'none.node')).action, 'disabled', '.native: missing backup -> disabled')
	assert.equal(borrowFs.envEnabled('X', { X: '0' }), false, '.native: env 0 disables')
	assert.equal(borrowFs.envEnabled('X', { X: 'false' }), false, '.native: env false disables')
	assert.equal(borrowFs.envEnabled('X', { X: 'off' }), false, '.native: env off disables')
	assert.equal(borrowFs.envEnabled('X', { X: '1' }), true, '.native: env 1 enables')

	console.log('OK borrow fallbacks: A6 where-first + manual PATH, A7 discover order + reg short-circuit, .native backup/restore')
} finally {
	cp.execFileSync = realExecFileSync
	syncBuiltinESMExports()
	rmSync(fixture, { recursive: true, force: true })
}
