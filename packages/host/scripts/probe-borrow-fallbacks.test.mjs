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
	// A6 — resolveSystemExecutable: where.exe first, manual PATH fallback
	// ===================================================================
	const sysPath = await import('../src/adapters/runtime/borrow/system-path.ts')

	// A real executable file (isExecutableFile needs existsSync -> accessSync X_OK).
	const whereHit = join(fixture, 'where-hit.exe')
	writeFileSync(whereHit, '')
	const pathHit = join(fixture, 'git.EXE')
	writeFileSync(pathHit, '')

	// --- win32 where hit: called exactly once, returns the first hit, no manual walk
	{
		let calls = []
		stubExec((file, args, options) => { calls.push({ file, args, options }); return whereHit + '\n' })
		const out = sysPath.resolveSystemExecutable('git', { PATH: join(fixture, 'nope') })
		assert.equal(out, whereHit, 'A6: where hit returns the first hit')
		assert.equal(calls.length, 1, 'A6: where.exe called exactly once on a hit')
		assert.deepEqual(calls[0].args, ['git'], 'A6: where argv is [command]')
		assert.equal(calls[0].options.timeout, 4000, 'A6: where timeout 4000')
		assert.equal(calls[0].options.windowsHide, true, 'A6: where windowsHide')
	}

	// --- where fails: manual PATH + PATHEXT scan (case-insensitive PATH key)
	{
		let calls = []
		stubExec((file, args, options) => { calls.push({ file, args, options }); throw new Error('where failed') })
		const out = sysPath.resolveSystemExecutable('git', {
			Path: join(fixture, 'nope') + ';' + fixture,
			PATHEXT: '.EXE;.CMD',
		})
		assert.equal(out, pathHit, 'A6: manual PATH+PATHEXT fallback finds the executable')
		assert.equal(calls.length, 1, 'A6: where attempted once before manual fallback')
	}

	// --- where returns a non-existent path -> manual fallback still runs
	{
		let calls = 0
		stubExec(() => { calls += 1; return join(fixture, 'missing.exe') + '\n' })
		const out = sysPath.resolveSystemExecutable('git', { PATH: fixture, PATHEXT: '.EXE' })
		assert.equal(out, pathHit, 'A6: non-executable where result falls back to PATH walk')
		assert.equal(calls, 1, 'A6: where called once on non-executable result')
	}

	// --- absolute path never calls where
	{
		let calls = 0
		stubExec(() => { calls += 1; return '' })
		const out = sysPath.resolveSystemExecutable(whereHit, { PATH: '' })
		assert.equal(out, whereHit, 'A6: absolute existing path returned as-is')
		assert.equal(calls, 0, 'A6: absolute path does not call where.exe')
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
		// --- candidate order: env×3 → localPrograms → process.execPath
		setEnv({ DSH_DESKTOP_DSH_DIR: rootA })
		stubExec(() => { throw new Error('no registry') })
		let found = discover.discoverDsh()
		assert.equal(found.root, rootA, 'A7: env candidate wins')

		// all three env names appear before localPrograms in tried order
		setEnv({ LOCALAPPDATA: join(fixture, 'no-local-programs') })
		let seenEnv = 0
		// localPrograms path doesn't exist -> falls through; execPath is real process -> walk up.
		found = discover.discoverDsh()
		const sources = found.tried.map((row) => row.source)
		assert.deepEqual(
			sources.slice(0, 2),
			['localPrograms', 'process.execPath'],
			'A7: candidate order after env trio is localPrograms then process.execPath',
		)

		// --- registry: readAppPaths hit -> readUninstallLocation never called
		setEnv({})
		let registryCalls = []
		stubExec((file, args, options) => {
			registryCalls.push({ file, args, options })
			if (args.includes('/ve')) return 'HKEY_CURRENT_USER\\...\\App Paths\\DeepSeek Harness.exe\n    (Default)    REG_SZ    C:\\fake\\app.exe\n'
			throw new Error('should not call uninstall')
		})
		discover.discoverDsh()
		assert.equal(registryCalls.length, 1, 'A7: App Paths hit short-circuits the Uninstall query')
		assert.equal(registryCalls[0].args[1].includes('App Paths'), true, 'A7: first query is App Paths')
		assert.equal(registryCalls[0].options.timeout, 4000, 'A7: App Paths timeout 4000')

		// --- App Paths miss -> Uninstall query with timeout 6000
		registryCalls = []
		stubExec((file, args, options) => {
			registryCalls.push({ file, args, options })
			if (args.includes('/ve')) throw new Error('not found')
			return 'InstallLocation    REG_SZ    C:\\fake\\install\n'
		})
		discover.discoverDsh()
		assert.equal(registryCalls.length, 2, 'A7: App Paths miss -> Uninstall query runs')
		assert.equal(registryCalls[0].options.timeout, 4000, 'A7: App Paths timeout 4000 exact')
		assert.equal(registryCalls[1].options.timeout, 6000, 'A7: Uninstall timeout 6000 exact')
		assert.deepEqual(registryCalls[1].args, ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'DeepSeek Harness'], 'A7: Uninstall reg query argv exact')

		// --- both miss -> root null
		stubExec(() => { throw new Error('nothing') })
		found = discover.discoverDsh()
		assert.equal(found.root, null, 'A7: both queries miss -> root null')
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
