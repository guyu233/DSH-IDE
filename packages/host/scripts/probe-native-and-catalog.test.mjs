#!/usr/bin/env node
/**
 * Wave 3 gates — H15 native gate fail-closed, R1/R2 native equivalence,
 * H16/H26 catalog TS build chain, H27 junction/where removal, H22-C vendor.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const repoRoot = join(here, '..', '..', '..')

// ---- H15: native gate fail-closed on missing artifacts -------------------
{
	const { nativeGate } = await import('../src/adapters/native/native-gate.ts')
	const empty = mkdtempSync(join(tmpdir(), 'dsh-native-gate-'))
	const missing = nativeGate(empty)
	assert.equal(missing.ok, false, 'missing native artifacts fail closed')
	assert.equal(missing.code, 'native-unavailable')
	assert.match(String(missing.error), /native-unavailable/)
	assert.match(String(missing.repair), /repair:/, 'repair path is provided')
	rmSync(empty, { recursive: true, force: true })

	const ok = nativeGate(pluginRoot)
	assert.equal(ok.ok, true, 'real native artifacts pass the gate: ' + (ok.error ?? ''))
}

// ---- R1: native sampler matches current-process RSS/handles ---------------
{
	const { loadNative, nativePluginRoot } = await import('../src/adapters/native/index.ts')
	const native = loadNative(nativePluginRoot())
	const batch = native.sampleProcesses([process.pid])
	assert.equal(batch.samples.length, 1)
	assert.equal(batch.samples[0].pid, process.pid)
	assert.ok((batch.samples[0].rssBytes ?? 0) > 0, 'R1 native rss sampled')
	assert.ok((batch.samples[0].handles ?? 0) > 0, 'R1 native handle count sampled')
}

// ---- R2: native registry discovery -----------------------------------------
{
	const { loadNative, nativePluginRoot } = await import('../src/adapters/native/index.ts')
	const d = loadNative(nativePluginRoot()).discoverRegistry()
	assert.ok(d !== null && typeof d === 'object', 'R2 discoverRegistry returns an object')
	assert.ok('appPaths' in d || 'uninstall' in d, 'R2 registry fields present')
}

// ---- H22-C: vendored windows-process-tree 0.8.0 prebuilt -------------------
{
	const vendor = join(pluginRoot, 'native', 'vendor', 'windows-process-tree')
	for (const rel of ['build/Release/windows_process_tree.node', 'lib/index.js', 'lib/promises.js', 'LICENSE', 'typings/windows-process-tree.d.ts']) {
		assert.ok(existsSync(join(vendor, rel)), 'vendor file present: ' + rel)
	}
	const pkg = JSON.parse(readFileSync(join(vendor, 'package.json'), 'utf8'))
	assert.equal(pkg.version, '0.8.0')
	assert.equal(pkg.license, 'MIT')
	const { loadWindowsProcessTree, nativePluginRoot } = await import('../src/adapters/native/index.ts')
	const wpt = loadWindowsProcessTree(nativePluginRoot())
	const list = await new Promise((resolve) => wpt.getProcessList(process.pid, resolve, wpt.ProcessDataFlag.Memory | wpt.ProcessDataFlag.CommandLine))
	assert.ok(Array.isArray(list) && list.length >= 1, 'H22-C getProcessList returns the tree list')
	assert.ok(list.some((p) => p.pid === process.pid), 'H22-C list contains the root pid')
	const withData = list.find((p) => p.pid === process.pid)
	assert.ok((withData.memory ?? 0) > 0, 'H22-C Memory flag carried')
}

// ---- H16/H26: catalog TS sources + esbuild-built single-file IIFE ----------
{
	const srcDir = join(pluginRoot, 'catalog', 'src')
	for (const part of ['00-prelude.ts', '10-i18n.ts', '20-workspace-launch.ts', '30-catalog-ui.ts', '40-composer.ts', '50-face-dnd.ts', '60-bridge-apply.ts']) {
		assert.ok(existsSync(join(srcDir, part)), 'catalog TS source present: ' + part)
	}
	const built = readFileSync(join(pluginRoot, 'catalog', 'client.js'), 'utf8')
	assert.match(built, /^\(\(\) => \{/, 'catalog/client.js is a single-file IIFE')
	assert.doesNotMatch(built, /^export\s/m, 'catalog/client.js is not an ES module')
	assert.match(built, /__ModuleLoader__\.load/, 'client registers through the DSH loader')
	const buildScript = readFileSync(join(pluginRoot, 'scripts', 'build-catalog-client.mjs'), 'utf8')
	assert.match(buildScript, /esbuild/, 'build uses esbuild')
	assert.match(buildScript, /loader: 'ts'/)
}

// ---- H27: makeJunction uses fs.symlinkSync junction; where.exe gone --------
{
	const fsSrc = readFileSync(join(pluginRoot, 'src', 'adapters', 'runtime', 'borrow', 'fs.ts'), 'utf8')
	assert.match(fsSrc, /symlinkSync\(target, linkPath, 'junction'\)/, 'makeJunction uses fs.symlinkSync junction')
	assert.doesNotMatch(fsSrc, /mklink/, 'no mklink child process')
	const spSrc = readFileSync(join(pluginRoot, 'src', 'adapters', 'runtime', 'borrow', 'system-path.ts'), 'utf8')
	assert.doesNotMatch(spSrc, /where\.exe|execFileSync/, 'where.exe subprocess removed')
	assert.match(spSrc, /winPathext/, 'pure JS PATH/PATHEXT walk kept')
}

console.log('OK wave3 gates: native gate fail-closed, R1/R2 native, H22-C vendor, catalog TS build, H27 junction/where')
