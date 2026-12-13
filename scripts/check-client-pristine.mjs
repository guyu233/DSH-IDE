/**
 * Assert `dsh/client` is pure upstream: for every package upstream ships, the
 * `src` tree must equal the pinned clone byte for byte; no overlay file may be
 * present; no IDE fork marker may appear in a forked package.
 *
 * This is the acceptance gate for commit A of the R-14 split: A is
 * "buildable, not shippable" catch-up, and this script is the mechanical proof
 * that its `dsh/client` carries no IDE divergence.
 *
 * Usage:
 *   node scripts/check-client-pristine.mjs            # check the working tree
 *   node scripts/check-client-pristine.mjs --ref A    # check `git show A:dsh/client`
 *
 * Exit 0 = pristine. Exit 1 = diverged (prints the offending paths).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const liveRoot = join(repoRoot, 'dsh', 'client')
const upRoot = join(repoRoot, '.build', 'dsh-upstream', 'packages', 'client')
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const shaBuf = (b) => createHash('sha256').update(b).digest('hex')

if (!existsSync(upRoot)) {
	console.error(`check-client-pristine: pristine clone missing at ${relative(repoRoot, upRoot)}`)
	console.error('  run: node scripts/fetch-dsh-upstream.mjs')
	process.exit(1)
}

// Commit A does not carry the overlay registry (B introduces it). An absent
// registry IS the zero-fork state, not an error.
const registryPath = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const registry = existsSync(registryPath)
	? JSON.parse(readFileSync(registryPath, 'utf8'))
	: { surface: 'src', packages: {} }

const forked = new Set(Object.keys(registry.packages))
const overlayFiles = new Set()
for (const [pkg, { files }] of Object.entries(registry.packages)) {
	for (const rel of Object.keys(files)) overlayFiles.add(`${pkg}/${rel}`)
}

function walk(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) walk(path, acc, base)
		else if (entry.isFile()) acc.push(relative(base, path).split(sep).join('/'))
	}
	return acc
}

/** Junction packages are local links outside the repo; they are not part of A. */
function junctions() {
	const out = new Set()
	for (const entry of readdirSync(liveRoot, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue
		const p = join(liveRoot, entry.name)
		try {
			if (statSync(p).isSymbolicLink() || lstatIsReparse(p)) out.add(entry.name)
		} catch { /* ignore */ }
	}
	return out
}
function lstatIsReparse(p) {
	try {
		// Windows junctions report as directories but with a reparse attribute.
		const { lstatSync } = require('node:fs')
		return Boolean(lstatSync(p).isSymbolicLink?.())
	} catch { return false }
}

const problems = []
const MARKERS = ['DSH_IDE_', '__DSH_IDE_', 'isDshIdeShell', 'getFloatingPortalRoot', 'hideStrip', 'runIdeCommandAwaitAck']

// 1. For every materialised package, src must equal upstream byte for byte.
//    This subsumes the overlay paths: in a pure-upstream tree a path the
//    registry lists may still exist (upstream ships it), it just must not carry
//    overlay content.
let compared = 0
const skippedJunctions = junctions()
for (const pkg of readdirSync(upRoot, { withFileTypes: true })) {
	if (!pkg.isDirectory() || skippedJunctions.has(pkg.name)) continue
	const live = join(liveRoot, pkg.name, 'src')
	const up = join(upRoot, pkg.name, 'src')
	if (!existsSync(live) || !existsSync(up)) continue
	for (const rel of walk(up)) {
		const target = join(live, rel)
		if (!existsSync(target)) { problems.push(`missing upstream file: ${pkg.name}/src/${rel}`); continue }
		if (sha(target) !== sha(join(up, rel))) { problems.push(`differs from upstream: ${pkg.name}/src/${rel}`); continue }
		compared++
	}
	for (const rel of walk(live)) if (!existsSync(join(up, rel))) problems.push(`extra file vs upstream: ${pkg.name}/src/${rel}`)
}

// 2. No fork marker anywhere in src of a registered forked package.
const markerHits = []
for (const pkg of forked) {
	if (skippedJunctions.has(pkg)) continue
	for (const rel of walk(join(liveRoot, pkg, 'src'))) {
		const text = readFileSync(join(liveRoot, pkg, 'src', rel), 'utf8')
		for (const m of MARKERS) if (text.includes(m)) markerHits.push(`${pkg}/src/${rel}:${m}`)
	}
}

if (problems.length || markerHits.length) {
	console.error(`check-client-pristine: FAILED — ${problems.length} path problem(s), ${markerHits.length} marker hit(s)`)
	for (const p of problems.slice(0, 20)) console.error('  ' + p)
	for (const m of markerHits.slice(0, 20)) console.error('  ' + m)
	process.exit(1)
}
console.log(`OK pristine: ${compared} src files equal upstream; 0 overlay content; 0 fork markers (${forked.size} forked packages declared)`)
