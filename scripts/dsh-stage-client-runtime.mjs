#!/usr/bin/env node
/**
 * Stage a slim in-tree DSH client runtime under <appDir>/dsh/client.
 *
 * Native shell (packaged + checkout) always loads lib-manifest.json from
 * dirname(out)/dsh/client — WI-042 包内携带 must ship this tree or Conversation
 * boot fails with ERR_FILE_NOT_FOUND → renderer "Failed to fetch".
 *
 * Copies only: lib-manifest.json + <pkg>/lib/** for packages[] (R-16: ui-layout included).
 * Skips src/, tests, node_modules, .tsbuildinfo.
 *
 * Usage:
 *   node scripts/dsh-stage-client-runtime.mjs --into dsh-ide-plugin/app
 *   node scripts/dsh-stage-client-runtime.mjs --into <installed appDir>
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { detectDshClientChanges, verifyOverlayRegistry } from './dsh-client-delta.mjs'
import { scanClientDirDevArtifacts, validateStagedManifest } from './dsh-staged-manifest.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientSrc = join(repoRoot, 'dsh', 'client')

const args = process.argv.slice(2)
let intoArg = null
for (let i = 0; i < args.length; i++) {
	if (args[i] === '--into' && args[i + 1]) {
		intoArg = args[++i]
	}
}
if (!intoArg) {
	console.error('usage: node scripts/dsh-stage-client-runtime.mjs --into <appDir>')
	process.exit(1)
}

const appDir = resolve(intoArg)
if (!existsSync(join(appDir, 'package.json')) || !existsSync(join(appDir, 'out', 'main.js'))) {
	console.error(`not an IDE appDir: ${appDir}`)
	process.exit(1)
}

const manifestPath = join(clientSrc, 'lib-manifest.json')
if (!existsSync(manifestPath)) {
	console.error(`missing ${manifestPath} — run node scripts/build-dsh-client.mjs`)
	process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const packages = Array.isArray(manifest.packages)
	? manifest.packages.filter((p) => typeof p === 'string')
	: []
if (packages.length === 0) {
	console.error('lib-manifest.json packages[] is empty')
	process.exit(1)
}
/**
 * R-19: `packages` is already the in-tree subset. Anything the manifest lists as
 * `source: 'host'` is deliberately not shipped — the Host serves those bytes.
 * Refuse to run against an old manifest that has no source map, because then
 * "absent" and "forgotten" would be indistinguishable in the staged app.
 */
if (!manifest.sources || typeof manifest.sources !== 'object') {
	console.error('lib-manifest.json has no sources{} — rebuild with node scripts/build-dsh-client.mjs (R-19)')
	process.exit(1)
}
const hostPackages = Array.isArray(manifest.hostPackages) ? manifest.hostPackages : []
const declaredInTree = Object.entries(manifest.sources)
	.filter(([, source]) => source === 'in-tree')
	.map(([name]) => name)
if (declaredInTree.length !== packages.length) {
	console.error(`lib-manifest.json inconsistent: packages[] has ${packages.length} but sources{} declares ${declaredInTree.length} in-tree`)
	process.exit(1)
}

// Re-detect live modifications at stage time. The manifest is a build cache and
// may lag a src edit; staging from a stale manifest would drop a modified
// package and make the runtime borrow the Host's unmodified bundle.
const changes = detectDshClientChanges({ repoRoot })
const stageProblems = [...changes.problems, ...verifyOverlayRegistry(changes, { repoRoot })]
if (stageProblems.length > 0) {
	console.error(`dsh-stage-client-runtime: client change detection failed (${stageProblems.length} problem(s)):`)
	for (const problem of stageProblems.slice(0, 20)) console.error(`  ${problem}`)
	console.error('run: node scripts/gen-client-overlays.mjs && node scripts/sync-client-overlays.mjs && node scripts/build-dsh-client.mjs')
	process.exit(1)
}
const forked = [...changes.forkedPackages].sort()
const manifestPackages = [...packages].sort()
if (forked.length !== manifestPackages.length || forked.some((name, i) => name !== manifestPackages[i])) {
	const missing = forked.filter((name) => !manifestPackages.includes(name))
	const stale = manifestPackages.filter((name) => !forked.includes(name))
	console.error('lib-manifest.json packages[] does not match the live modification set:')
	if (missing.length) console.error(`  missing modified package(s): ${missing.join(', ')}`)
	if (stale.length) console.error(`  stale package(s) no longer modified: ${stale.join(', ')}`)
	console.error('rebuild with node scripts/build-dsh-client.mjs before staging')
	process.exit(1)
}
if (!changes.identity.dshCommit) {
	console.error('dsh/client/SOURCE.md has no baseline commit — cannot stage a version-gated runtime')
	process.exit(1)
}

const destRoot = join(appDir, 'dsh', 'client')
if (existsSync(destRoot)) {
	rmSync(destRoot, { recursive: true, force: true })
}
mkdirSync(destRoot, { recursive: true })

const runtimeManifest = {
	schema: 2,
	packages: manifestPackages,
	baseline: {
		dshTag: changes.identity.dshTag,
		dshCommit: changes.identity.dshCommit,
		dshVersion: changes.identity.dshVersion ?? manifest.baseline?.dshVersion ?? null,
	},
}
for (const key of ['dshTag', 'dshVersion']) {
	if (typeof runtimeManifest.baseline[key] !== 'string' || runtimeManifest.baseline[key].trim() === '') {
		delete runtimeManifest.baseline[key]
	}
}
// WB-Q21 / D1: stage release build ids from the verified dev-time provenance
// record into baseline.acceptedReleaseBuildIds (runtime never reads the file).
{
	const provenancePath = join(clientSrc, 'RELEASE-PROVENANCE.json')
	if (existsSync(provenancePath)) {
		let provenance
		try {
			provenance = JSON.parse(readFileSync(provenancePath, 'utf8'))
		} catch (error) {
			console.error(`dsh-stage-client-runtime: RELEASE-PROVENANCE.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
			process.exit(1)
		}
		const version = runtimeManifest.baseline.dshVersion
		const ids = []
		if (typeof provenance?.sourceBaseline?.commit !== 'string'
			|| provenance.sourceBaseline.commit.toLowerCase() !== String(changes.identity.dshCommit).toLowerCase()) {
			console.error('dsh-stage-client-runtime: RELEASE-PROVENANCE.json sourceBaseline.commit does not match the sealed client baseline commit')
			process.exit(1)
		}
		for (const entry of Array.isArray(provenance?.entries) ? provenance.entries : []) {
			if (entry?.version !== version) continue
			if (typeof entry?.buildId !== 'string') continue
			const id = entry.buildId.trim().toLowerCase()
			if (!ids.includes(id)) ids.push(id)
		}
		if (ids.length === 0) {
			console.error(`dsh-stage-client-runtime: RELEASE-PROVENANCE.json has no accepted release build id for version ${String(version ?? '(none)')} — fail-closed`)
			process.exit(1)
		}
		if (typeof version !== 'string' || version.trim() === '') {
			console.error('dsh-stage-client-runtime: RELEASE-PROVENANCE.json entries require a baseline dshVersion — fail-closed')
			process.exit(1)
		}
		runtimeManifest.baseline.acceptedReleaseBuildIds = ids.sort()
	}
}
const manifestProblems = validateStagedManifest(runtimeManifest)
if (manifestProblems.length > 0) {
	console.error(`dsh-stage-client-runtime: staged manifest contract failed (${manifestProblems.length} problem(s)):`)
	for (const problem of manifestProblems) console.error(`  ${problem}`)
	process.exit(1)
}

let copied = 0
let bytes = 0
const missing = []
for (const name of packages) {
	const libSrc = join(clientSrc, name, 'lib')
	if (!existsSync(libSrc)) {
		missing.push(name)
		continue
	}
	const libDest = join(destRoot, name, 'lib')
	mkdirSync(dirname(libDest), { recursive: true })
	cpSync(libSrc, libDest, { recursive: true, filter: (src) => !/\.(tsbuildinfo|d\.ts|d\.ts\.map|js\.map)$/.test(src) })
	// Shell resolve prefers lib/client.js; connection (and similar) only ship
	// client.browser.js — alias so vscode-file loads do not ERR_FILE_NOT_FOUND.
	ensureClientJsAlias(libDest)
	copied += 1
	bytes += dirBytes(libDest)
}

if (missing.length > 0) {
	console.error(`missing lib/ for packages: ${missing.join(', ')}`)
	process.exit(1)
}

// Fail closed: shell boot entry must exist.
const uiLayout = join(destRoot, 'ui-layout', 'lib', 'client.js')
if (!existsSync(uiLayout)) {
	console.error(`missing ui-layout entry: ${uiLayout}`)
	process.exit(1)
}

// The staged app must contain exactly the in-tree packages' libs plus the
// minimal runtime manifest — no Host packages, no dev-only detection metadata.
const stagedPackages = readdirSync(destRoot, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)
	.sort()
if (stagedPackages.length !== manifestPackages.length || stagedPackages.some((name, i) => name !== manifestPackages[i])) {
	const extra = stagedPackages.filter((name) => !manifestPackages.includes(name))
	const absent = manifestPackages.filter((name) => !stagedPackages.includes(name))
	console.error(`staged client tree mismatch: extra=[${extra.join(', ')}] missing=[${absent.join(', ')}]`)
	process.exit(1)
}
const stagedManifestPath = join(destRoot, 'lib-manifest.json')
writeFileSync(stagedManifestPath, `${JSON.stringify(runtimeManifest, null, '\t')}\n`)
const devArtifactProblems = scanClientDirDevArtifacts(destRoot)
if (devArtifactProblems.length > 0) {
	console.error(`dsh-stage-client-runtime: staged client dev-artifact gate failed (${devArtifactProblems.length} problem(s)):`)
	for (const problem of devArtifactProblems) console.error(`  ${problem}`)
	process.exit(1)
}

console.log(`staged client runtime → ${destRoot}`)
console.log(`  packages ${copied}/${packages.length}  lib bytes ${(bytes / 1e6).toFixed(1)} MB  baseline ${runtimeManifest.baseline.dshTag ?? runtimeManifest.baseline.dshCommit.slice(0, 12)}`)
console.log('  (dev-only baseline/overlay/change-report files are not staged)')

function ensureClientJsAlias(libDir) {
	const clientJs = join(libDir, 'client.js')
	if (existsSync(clientJs)) return
	const browser = join(libDir, 'client.browser.js')
	if (existsSync(browser)) {
		cpSync(browser, clientJs)
	}
}

function dirBytes(dir) {
	let total = 0
	for (const name of readdirSync(dir)) {
		const p = join(dir, name)
		const st = statSync(p)
		if (st.isDirectory()) total += dirBytes(p)
		else total += st.size
	}
	return total
}
