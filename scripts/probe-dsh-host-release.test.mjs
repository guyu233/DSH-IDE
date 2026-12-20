#!/usr/bin/env node
/**
 * WB-Q21 · Host release gate (dshHostRelease.ts) behavioural probe.
 *
 * Stage 0 landing: the module is a pure function over two plain objects, so we
 * bundle the REAL source with esbuild (repo precedent: probe-bus-workbench) and
 * exercise every branch of checkDshHostRelease without a live Host.
 *
 * Contract: docs/architecture/04-Workbench契约基线.md §5.2 (Host version gate), §6 Q1=A.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const modulePath = join(repoRoot, 'packages/workbench/src/vs/workbench/services/dshShell/common/dshHostRelease.ts')
const require = createRequire(join(repoRoot, 'package.json'))
const esbuild = require('esbuild')

const FULL_COMMIT = '741a7ae1a55f760398cf93ae3fd9dbd97cb07e90'
const OTHER_COMMIT = '9e7a0955611d0ce6ad198b8b750cbb90ee1d120b'

const built = await esbuild.build({
	entryPoints: [modulePath],
	bundle: true,
	platform: 'node',
	format: 'esm',
	write: false,
})
const outDir = mkdtempSync(join(tmpdir(), 'dsh-host-release-probe-'))
const outFile = join(outDir, 'dshHostRelease.mjs')
writeFileSync(outFile, built.outputFiles[0].text)
const { checkDshHostRelease } = await import(pathToFileURL(outFile).href)
rmSync(outDir, { recursive: true, force: true })

let cases = 0
function check(name, fn) {
	fn()
	cases += 1
	console.log(`OK ${name}`)
}

check('matching full commit → ok', () => {
	assert.deepEqual(
		checkDshHostRelease({ version: '0.3.0-alpha.1', commit: FULL_COMMIT }, { dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' }),
		{ ok: true },
	)
})

check('short commit prefix (>=7) on either side → ok', () => {
	assert.deepEqual(checkDshHostRelease({ commit: FULL_COMMIT.slice(0, 12) }, { dshCommit: FULL_COMMIT }), { ok: true })
	assert.deepEqual(checkDshHostRelease({ commit: FULL_COMMIT }, { dshCommit: FULL_COMMIT.slice(0, 12) }), { ok: true })
})

check('commit case is normalized', () => {
	assert.deepEqual(checkDshHostRelease({ commit: FULL_COMMIT.toUpperCase() }, { dshCommit: FULL_COMMIT }), { ok: true })
})

check('too-short commit prefix (<7) fails closed as mismatch', () => {
	const r = checkDshHostRelease({ commit: FULL_COMMIT.slice(0, 6) }, { dshCommit: FULL_COMMIT })
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('version fallback when Host publishes no commit', () => {
	assert.deepEqual(checkDshHostRelease({ version: '0.3.0-alpha.1' }, { dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' }), { ok: true })
})

check('version fallback mismatch → fail closed', () => {
	const r = checkDshHostRelease({ version: '0.3.0-rc.4' }, { dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' })
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('version fallback with no baseline version → fail closed', () => {
	const r = checkDshHostRelease({ version: '0.3.0-alpha.1' }, { dshCommit: FULL_COMMIT })
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('commit mismatch → fail closed', () => {
	const r = checkDshHostRelease({ commit: OTHER_COMMIT }, { dshCommit: FULL_COMMIT })
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('missing baseline identity → fail closed (UNVERIFIED)', () => {
	for (const baseline of [undefined, {}, { dshCommit: '', dshVersion: '' }, { dshCommit: null }]) {
		const r = checkDshHostRelease({ commit: FULL_COMMIT }, baseline)
		assert.equal(r.ok, false, `baseline ${JSON.stringify(baseline)} must be rejected`)
		assert.equal(r.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED')
	}
})

check('missing release identity → fail closed (UNVERIFIED)', () => {
	for (const release of [undefined, null, {}, { version: '  ' }, { commit: '' }]) {
		const r = checkDshHostRelease(release, { dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' })
		assert.equal(r.ok, false, `release ${JSON.stringify(release)} must be rejected`)
		assert.equal(r.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED')
	}
})

check('Host commit cannot be checked against a version-only baseline → UNVERIFIED', () => {
	const r = checkDshHostRelease({ commit: FULL_COMMIT }, { dshVersion: '0.3.0-alpha.1' })
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED')
})

// ── D1: acceptedReleaseBuildIds (release build id namespace) ────────────────

const RC4_COMMIT = '22a53e17f6b4c38096bfa655da76c46f2f9887b3'
const RC4_BUILD_ID = '63fc956'
const rc4Baseline = {
	dshTag: 'dsh-v0.3.0-rc.4',
	dshCommit: RC4_COMMIT,
	dshVersion: '0.3.0-rc.4',
	acceptedReleaseBuildIds: [RC4_BUILD_ID],
}

check('D1 official release build id + matching version → ok', () => {
	assert.deepEqual(checkDshHostRelease({ version: '0.3.0-rc.4', commit: RC4_BUILD_ID }, rc4Baseline), { ok: true })
})

check('D1 accepted build id with wrong Host version → fail closed', () => {
	const r = checkDshHostRelease({ version: '0.3.0-rc.3', commit: RC4_BUILD_ID }, rc4Baseline)
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('D1 accepted build id with no Host version → fail closed', () => {
	const r = checkDshHostRelease({ commit: RC4_BUILD_ID }, rc4Baseline)
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('D1 unknown release build id → fail closed', () => {
	const r = checkDshHostRelease({ version: '0.3.0-rc.4', commit: 'deadbee' }, rc4Baseline)
	assert.equal(r.ok, false)
	assert.equal(r.code, 'DSH_IDE_HOST_VERSION_MISMATCH')
})

check('D1 unknown build id is not rescued by the version-only fallback', () => {
	// A Host that publishes a known-version but unknown build id must be rejected:
	// version fallback only applies when the Host publishes no commit at all.
	const r = checkDshHostRelease({ version: '0.3.0-rc.4', commit: 'badge01' }, rc4Baseline)
	assert.equal(r.ok, false)
})

check('D1 source commit match still accepted when whitelist exists', () => {
	assert.deepEqual(checkDshHostRelease({ version: '0.3.0-rc.4', commit: RC4_COMMIT.slice(0, 12) }, rc4Baseline), { ok: true })
})

check('D1 malformed / empty / duplicate whitelist → fail closed (UNVERIFIED)', () => {
	for (const ids of [[], [RC4_BUILD_ID, RC4_BUILD_ID], ['xyz'], [123], '63fc956', ['63f'], ['a'.repeat(41)]]) {
		const r = checkDshHostRelease({ version: '0.3.0-rc.4', commit: RC4_BUILD_ID }, { ...rc4Baseline, acceptedReleaseBuildIds: ids })
		assert.equal(r.ok, false, `ids ${JSON.stringify(ids)} must be rejected`)
		assert.equal(r.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED')
	}
})

check('D1 version-only fallback preserved when Host publishes no commit', () => {
	assert.deepEqual(checkDshHostRelease({ version: '0.3.0-rc.4' }, rc4Baseline), { ok: true })
})

console.log(`OK dsh host release gate: ${cases} cases`)
