#!/usr/bin/env node
/**
 * Wave 1 (WB-Q22 / WB-Q3 / WB-Q21): dshNativeShell asset routing wiring probe.
 *
 * Static assertions over the real `dshNativeShell.ts` source. They pin the three
 * baseline wiring rules the wave-1 prompt asks to make automatable without
 * changing runtime behaviour:
 *
 *   1. a fully clean Host combo batch is loaded as ONE request (exact combo URL,
 *      never rewritten per entry);
 *   2. a combo batch containing an in-tree package is split per entry, and an
 *      in-tree local failure degrades (`DSH_IDE_CLIENT_ASSET_MISSING`) — it
 *      never silently falls back to the Host copy of that package;
 *   3. the Host release gate compares `bootManifest.release` with the in-tree
 *      manifest `baseline` via `checkDshHostRelease` and fails closed.
 *
 * The pure decision functions (`multiModuleComboEntries`,
 * `singlePackageComboReference`, `checkDshHostRelease`) are additionally
 * exercised by the existing mocha unit suites; this probe runs in
 * `dsh:quality` without a browser/Electron runtime.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const file = join(repoRoot, 'packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts')
assert.ok(existsSync(file), `dshNativeShell.ts missing: ${file}`)
const source = readFileSync(file, 'utf8')

function count(haystack, needle) {
	let n = 0
	let i = 0
	while ((i = haystack.indexOf(needle, i)) !== -1) { n++; i += needle.length }
	return n
}
function between(startNeedle, endNeedle, label) {
	const s = source.indexOf(startNeedle)
	assert.ok(s >= 0, `${label}: start not found (${startNeedle})`)
	const e = source.indexOf(endNeedle, s + startNeedle.length)
	assert.ok(e > s, `${label}: end not found (${endNeedle})`)
	return source.slice(s, e)
}

// ---- 1) combo whole-batch load ------------------------------------------------
const comboBlock = between('const comboEntries = multiModuleComboEntries(url);', 'const candidates = tryLocalUrlCandidates(url);', 'loadBundle combo block')
assert.ok(comboBlock.includes('if (comboEntries !== undefined)'), 'loadBundle must branch on a multi-module combo')
const cleanBranch = between('if (!containsInTree) {', 'const loads: Promise<void>[] = [];', 'clean combo branch')
assert.ok(
	/await loadScript\(toHostAbsolute\(url\), false\);\s*return;/.test(cleanBranch),
	'fully clean combo must load the exact Host combo URL in one loadScript call and return (no per-entry rewrite)',
)
assert.ok(!cleanBranch.includes('loadFirstCandidate'), 'fully clean combo must not be split into per-entry loads')
assert.ok(!cleanBranch.includes('entryUrlById'), 'fully clean combo must not resolve per-entry URLs')

// ---- 2) in-tree combo split + local-only failure, no Host fallback ------------
const splitBlock = between('const loads: Promise<void>[] = [];', 'const candidates = tryLocalUrlCandidates(url);', 'in-tree combo split block')
assert.ok(splitBlock.includes('for (const id of comboEntries)'), 'in-tree-containing combo must iterate entries')
assert.ok(splitBlock.includes('const candidates = tryLocalUrlCandidates(entryUrl);'), 'each combo member must try local candidates first')
assert.ok(splitBlock.includes('loads.push(loadFirstCandidate(candidates, entryUrl));'), 'in-tree candidates must go through loadFirstCandidate (degrade on failure)')
assert.ok(splitBlock.includes('await Promise.all(loads);'), 'split combo must await all per-entry loads')

// A package listed in the in-tree manifest must never fall back to the Host URL
// when all local candidates fail: loadFirstCandidate throws degrade(...MISSING).
const loadFirstBlock = between('const loadFirstCandidate = async', 'const resolveAsset = (url: string)', 'loadFirstCandidate')
assert.ok(loadFirstBlock.includes('await loadScript(candidate, false);'), 'loadFirstCandidate loads local candidates')
assert.ok(
	/throw degrade\('DSH_IDE_CLIENT_ASSET_MISSING', originalUrl/.test(loadFirstBlock),
	'loadFirstCandidate must throw DSH_IDE_CLIENT_ASSET_MISSING after local candidates fail',
)
assert.ok(!loadFirstBlock.includes('toHostAbsolute('), 'loadFirstCandidate must not fall back to the Host URL')
assert.ok(!loadFirstBlock.includes('toHostAbsolute('), 'loadFirstCandidate must not rewrite the URL')

// Single (non-combo) in-tree package: local candidates only, no Host fallback.
const singleStart = source.indexOf('const candidates = tryLocalUrlCandidates(url);')
assert.ok(singleStart >= 0, 'single bundle block start not found')
const singleBlock = source.slice(singleStart, source.indexOf('await loadScript(toHostAbsolute(url), false);', singleStart))
assert.ok(singleBlock.length > 0, 'single bundle block end not found')
assert.ok(singleBlock.includes('await loadFirstCandidate(candidates, url);'), 'single in-tree package must use loadFirstCandidate')
assert.ok(singleBlock.includes('return;'), 'single in-tree package must return after local attempt (no Host fallback)')

// ---- 3) baseline release gate wiring -------------------------------------------
const gateBlock = between('// Hybrid split gate:', 'await loadScript(payload.shell.bootstrapUrl, false);', 'baseline release gate')
assert.ok(gateBlock.includes('const hostRelease = (bootManifest as { readonly release?: unknown } | null)?.release;'), 'gate reads boot manifest release')
assert.ok(gateBlock.includes('checkDshHostRelease(hostRelease, inTreeManifest.baseline)'), 'gate passes in-tree manifest baseline to checkDshHostRelease')
assert.ok(gateBlock.includes('if (!releaseCheck.ok) {'), 'gate fails closed on !ok')
assert.ok(gateBlock.includes("throw degrade(releaseCheck.code, 'host-release', releaseCheck.message);"), 'gate degrades with check code')
assert.ok(source.includes("import { checkDshHostRelease, type IDshClientBaseline } from '../common/dshHostRelease.js';"), 'imports checkDshHostRelease from common module')

// ---- 4) degrade vocabulary + in-tree manifest shape ---------------------------
for (const code of ['DSH_IDE_HOST_ASSET_UNREACHABLE', 'DSH_IDE_CLIENT_ASSET_MISSING', 'DSH_IDE_HOST_VERSION_UNVERIFIED', 'DSH_IDE_HOST_VERSION_MISMATCH']) {
	assert.ok(source.includes(`'${code}'`), `degrade vocabulary must declare ${code}`)
}
assert.ok(source.includes("join(clientRoot, 'lib-manifest.json')"), 'in-tree manifest read from dsh/client/lib-manifest.json')
assert.ok(count(source, 'const inTreePackages = inTreeManifest.packages;') === 1, 'in-tree package set bound once from manifest')

console.log('OK dshNativeShell asset wiring: clean combo whole-batch, in-tree combo split + local-only degrade, baseline release gate')
