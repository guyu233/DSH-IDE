#!/usr/bin/env node
/**
 * Plain-Node gate probe for the staged DSH client manifest and packaged app.
 * No mocha and no extra dependencies: every case is an assert + OK line.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STAGED_BASELINE_KEYS, STAGED_MANIFEST_KEYS, validateStagedManifest } from './dsh-staged-manifest.mjs'
import { scanPackagedApp } from './dsh-scan-packaged-artifacts.mjs'

const require = createRequire(import.meta.url)
const asar = require('asar')
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const COMMIT = '741a7ae1a55f760398cf93ae3fd9dbd97cb07e90'
const LEGAL_MANIFEST = {
	schema: 2,
	packages: ['ui-layout'],
	baseline: { dshTag: 'dsh-v0.3.0-alpha.1', dshCommit: COMMIT, dshVersion: '0.3.0-alpha.1' },
}

const tempDirs = []
let cases = 0

function makeTemp(prefix) {
	const dir = mkdtempSync(join(tmpdir(), prefix))
	tempDirs.push(dir)
	return dir
}

function writeJson(path, value) {
	mkdirSync(dirname(path), { recursive: true })
	writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
}

function writeFile(path, text = 'fixture\n') {
	mkdirSync(dirname(path), { recursive: true })
	writeFileSync(path, text)
}

async function caseRun(label, fn) {
	await fn()
	cases += 1
	console.log(`OK ${label}`)
}

function hasProblem(result, needle) {
	return result.problems.find((problem) => problem.includes(needle))
}

async function main() {
	await caseRun('validateStagedManifest accepts the legal contract shape', () => {
		assert.deepEqual(STAGED_MANIFEST_KEYS, ['schema', 'packages', 'baseline'])
		assert.deepEqual(STAGED_BASELINE_KEYS, ['dshTag', 'dshCommit', 'dshVersion', 'acceptedReleaseBuildIds'])
		assert.deepEqual(validateStagedManifest(LEGAL_MANIFEST), [])
		assert.deepEqual(validateStagedManifest({ ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, acceptedReleaseBuildIds: ['63fc956'] } }), [])
	})

	await caseRun('validateStagedManifest rejects extra/stale/relaxed fields', () => {
		const rejections = [
			['stagedAt', { ...LEGAL_MANIFEST, stagedAt: new Date().toISOString() }, 'stagedAt'],
			['stagedMethod', { ...LEGAL_MANIFEST, stagedMethod: 'scripts/dsh-stage-client-runtime.mjs' }, 'stagedMethod'],
			['sources', { ...LEGAL_MANIFEST, sources: {} }, 'sources'],
			['generatedAt', { ...LEGAL_MANIFEST, generatedAt: new Date().toISOString() }, 'generatedAt'],
			['baseline.stagedAt', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, stagedAt: 'now' } }, 'stagedAt'],
			['baseline.dshSource', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, dshSource: '.build/dsh-source' } }, 'dshSource'],
			['missing commit', { ...LEGAL_MANIFEST, baseline: { dshTag: 'dsh-v0.3.0-alpha.1' } }, 'dshCommit'],
			['short commit', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, dshCommit: COMMIT.slice(0, 8) } }, 'dshCommit'],
			['non-hex commit', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, dshCommit: `${'z'.repeat(39)}1` } }, 'dshCommit'],
			['non-string tag', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, dshTag: 1 } }, 'dshTag'],
			['non-string version', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, dshVersion: 1 } }, 'dshVersion'],
			['empty packages', { ...LEGAL_MANIFEST, packages: [] }, 'packages'],
			['wrong schema', { ...LEGAL_MANIFEST, schema: 1 }, 'schema'],
			['empty acceptedReleaseBuildIds', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, acceptedReleaseBuildIds: [] } }, 'acceptedReleaseBuildIds'],
			['duplicate acceptedReleaseBuildIds', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, acceptedReleaseBuildIds: ['63fc956', '63fc956'] } }, 'duplicates'],
			['bad acceptedReleaseBuildIds id', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, acceptedReleaseBuildIds: ['xyz'] } }, 'acceptedReleaseBuildIds'],
			['non-array acceptedReleaseBuildIds', { ...LEGAL_MANIFEST, baseline: { ...LEGAL_MANIFEST.baseline, acceptedReleaseBuildIds: '63fc956' } }, 'acceptedReleaseBuildIds'],
		]
		for (const [label, manifest, needle] of rejections) {
			const problems = validateStagedManifest(manifest)
			assert.ok(problems.length > 0, `${label}: expected rejection`)
			assert.ok(problems.some((problem) => problem.includes(needle)), `${label}: ${JSON.stringify(problems)}`)
		}
	})

	await caseRun('real staging script writes exactly the minimal manifest', () => {
		const appDir = makeTemp('dsh-stage-fixture-')
		writeJson(join(appDir, 'package.json'), { name: 'fixture' })
		writeFile(join(appDir, 'out', 'main.js'))
		const staged = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'dsh-stage-client-runtime.mjs'), '--into', appDir], {
			cwd: repoRoot,
			encoding: 'utf8',
		})
		assert.equal(staged.status, 0, `staging failed:\n${staged.stdout ?? ''}\n${staged.stderr ?? ''}`)
		const manifestPath = join(appDir, 'dsh', 'client', 'lib-manifest.json')
		assert.ok(existsSync(manifestPath), 'staged manifest missing')
		const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
		assert.deepEqual(Object.keys(manifest).sort(), ['baseline', 'packages', 'schema'])
		assert.equal(manifest.schema, 2)
		assert.deepEqual(Object.keys(manifest.baseline).sort(), ['acceptedReleaseBuildIds', 'dshCommit', 'dshTag', 'dshVersion'])
		assert.match(manifest.baseline.dshCommit, /^[0-9a-f]{40}$/i)
		// DSH 0.4.0-alpha.2 upgrade (2026-12-26): the staged accepted release build ids come from RELEASE-PROVENANCE entries of the pinned version (rc.4 legacy 63fc956 + alpha.1 30555dc + current fcc1365).
		assert.ok(Array.isArray(manifest.baseline.acceptedReleaseBuildIds) && manifest.baseline.acceptedReleaseBuildIds.length > 0, 'release build id(s) must be staged from RELEASE-PROVENANCE.json')
		assert.ok(manifest.baseline.acceptedReleaseBuildIds.includes('fcc1365'), '0.4.0-alpha.2 release build id must be staged from RELEASE-PROVENANCE.json');
		assert.equal(manifest.baseline.dshVersion, '0.4.0-alpha.2', 'staged baseline version follows the 0.4.0-alpha.2 upgrade')
		assert.deepEqual(validateStagedManifest(manifest), [])
		assert.deepEqual(Object.keys({ ...manifest, stagedAt: 'now' }).sort(), ['baseline', 'packages', 'schema', 'stagedAt'])
		assert.ok(validateStagedManifest({ ...manifest, stagedAt: 'now' }).some((problem) => problem.includes('stagedAt')))
		const sourceManifest = JSON.parse(readFileSync(join(repoRoot, 'dsh', 'client', 'lib-manifest.json'), 'utf8'))
		assert.deepEqual(manifest.packages, [...sourceManifest.packages].sort())
		for (const forbidden of ['client-baseline.json', 'client-overlays.json', 'lib-stamp.json', 'SOURCE.md', 'dsh-client-change-report.json', 'dsh-client-changes.json']) {
			assert.ok(!existsSync(join(appDir, 'dsh', 'client', forbidden)), `staged forbidden file: ${forbidden}`)
		}
		assert.ok(existsSync(join(appDir, 'dsh', 'client', 'ui-layout', 'lib', 'client.js')), 'ui-layout entry missing')
		// Layout refactor (2026-12-21, LY-3/LY-4): ui-sidebar is an in-tree fork
		// again (right-placed main sidebar, no in-frame toggle), so the fork set is
		// 15 packages; ui-layout and ui-sidebar-right stay in-tree too.
		assert.ok(manifest.packages.length >= 15, `expected full 15-package staging, got ${manifest.packages.length}`)
		assert.ok(manifest.packages.includes('ui-layout'), 'ui-layout must stay in-tree')
		assert.ok(manifest.packages.includes('ui-sidebar'), 'ui-sidebar is an in-tree fork again (right-column main sidebar)')
		assert.ok(manifest.packages.includes('ui-sidebar-right'), 'ui-sidebar-right stays in-tree (rightbar as editor tabs)')
	})

	await caseRun('scanPackagedApp detects forbidden disk dev artifacts', () => {
		const appDir = makeTemp('dsh-packaged-fixture-')
		writeJson(join(appDir, 'dsh', 'client', 'lib-manifest.json'), LEGAL_MANIFEST)
		writeFile(join(appDir, 'dsh', 'client', 'ui-layout', 'lib', 'client.js'))
		assert.deepEqual(scanPackagedApp(appDir).problems, [])

		const cases = [
			['client-baseline.json', 'client-baseline.json'],
			['lib-stamp.json', 'lib-stamp.json'],
			['SOURCE.md', 'SOURCE.md'],
			['dsh-client-change-report.json', 'dsh-client-change-report.json'],
		]
		for (const [name, needle] of cases) {
			const file = join(appDir, 'dsh', 'client', name)
			writeFile(file)
			const result = scanPackagedApp(appDir)
			assert.ok(hasProblem(result, needle), `${name}: ${JSON.stringify(result.problems)}`)
			rmSync(file, { force: true })
		}
		writeFile(join(appDir, '.build', 'dsh-client-change-report.json'))
		assert.ok(hasProblem(scanPackagedApp(appDir), 'app/.build'))
		rmSync(join(appDir, '.build'), { recursive: true, force: true })
	})

	await caseRun('scanPackagedApp detects forbidden asar entries', async () => {
		const appDir = makeTemp('dsh-asar-fixture-')
		const cleanSrc = makeTemp('dsh-asar-clean-')
		writeFile(join(cleanSrc, 'dsh', 'client', 'lib-manifest.json'), `${JSON.stringify(LEGAL_MANIFEST, null, 2)}\n`)
		writeFile(join(cleanSrc, 'out', 'main.js'))
		await asar.createPackage(cleanSrc, join(appDir, 'node_modules.asar'))
		writeJson(join(appDir, 'dsh', 'client', 'lib-manifest.json'), LEGAL_MANIFEST)
		const clean = scanPackagedApp(appDir)
		assert.deepEqual(clean.problems, [], JSON.stringify(clean.problems))
		assert.deepEqual(clean.scannedAsar, ['node_modules.asar'])

		const dirtySrc = makeTemp('dsh-asar-dirty-')
		writeFile(join(dirtySrc, 'dsh', 'client', 'lib-stamp.json'))
		writeFile(join(dirtySrc, 'out', 'main.js'))
		mkdirSync(join(appDir, 'resources'), { recursive: true })
		await asar.createPackage(dirtySrc, join(appDir, 'resources', 'app.asar'))
		const dirty = scanPackagedApp(appDir)
		assert.ok(hasProblem(dirty, 'lib-stamp.json'), JSON.stringify(dirty.problems))
		assert.deepEqual(dirty.scannedAsar.sort(), ['node_modules.asar', 'resources/app.asar'])
	})

	await caseRun('scanPackagedApp reports malformed asar as a problem', () => {
		const appDir = makeTemp('dsh-asar-malformed-')
		writeJson(join(appDir, 'dsh', 'client', 'lib-manifest.json'), LEGAL_MANIFEST)
		writeFile(join(appDir, 'broken.asar'), 'not an asar')
		const result = scanPackagedApp(appDir)
		assert.ok(hasProblem(result, 'broken.asar'), JSON.stringify(result.problems))
	})

	const realApp = join(repoRoot, 'packages', 'host', 'app')
	if (existsSync(realApp)) {
		const real = scanPackagedApp(realApp)
		if (real.problems.length > 0) {
			console.log(`INFO real packages/host/app scan: ${real.problems.length} problem(s), first: ${real.problems[0]}`)
		} else {
			console.log('INFO real packages/host/app scan: clean')
		}
	}
}

try {
	await main()
} finally {
	for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
}
console.log(`OK packaging gates: ${cases} cases`)
