/**
 * Assert `dsh/client` is pure upstream: for every package upstream ships, the
 * `src` tree must equal the pinned clone byte for byte; no IDE fork marker may
 * appear in a forked package.
 *
 * This is the acceptance gate for commit A of the R-14 split: A is
 * "buildable, not shippable" catch-up, and this script is the mechanical proof
 * that its `dsh/client` carries no IDE divergence.
 *
 * Two modes:
 *   node scripts/check-client-pristine.mjs                 # check the working tree
 *   node scripts/check-client-pristine.mjs --ref <commit>  # check a committed tree
 *
 * `--ref` compares `git show <ref>:dsh/client/...` blobs, so commit A can be
 * re-verified at any time without disturbing the working tree (the working tree
 * after commit B legitimately carries the forks).
 *
 * Exit 0 = pristine. Exit 1 = diverged (prints the offending paths).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const liveRoot = join(repoRoot, 'dsh', 'client')
const upRoot = join(repoRoot, '.build', 'dsh-upstream', 'packages', 'client')

const refIndex = process.argv.indexOf('--ref')
const ref = refIndex >= 0 ? process.argv[refIndex + 1] : null
if (refIndex >= 0 && !ref) {
	console.error('check-client-pristine: --ref needs a commit/branch/tag')
	process.exit(1)
}

if (!existsSync(upRoot)) {
	console.error(`check-client-pristine: pristine clone missing at ${relative(repoRoot, upRoot)}`)
	console.error('  run: node scripts/fetch-dsh-upstream.mjs')
	process.exit(1)
}

/** Read a path's bytes either from `ref` or from the working tree. */
function readAt(rel) {
	if (!ref) {
		const p = join(liveRoot, rel)
		return existsSync(p) ? readFileSync(p) : null
	}
	try {
		return execFileSync('git', ['show', `${ref}:dsh/client/${rel}`], {
			cwd: repoRoot, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
		})
	} catch { return null }
}

/** All paths under `ref:dsh/client` (or the working tree). */
function listAt() {
	if (!ref) {
		const out = []
		const walk = (dir, base) => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				const p = join(dir, entry.name)
				if (entry.isDirectory()) walk(p, base)
				else if (entry.isFile()) out.push(relative(base, p).split(sep).join('/'))
			}
		}
		walk(liveRoot, liveRoot)
		return out
	}
	return execFileSync('git', ['ls-tree', '-r', '--name-only', ref, '--', 'dsh/client'], {
		cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
	}).split(/\r?\n/).filter(Boolean).map((p) => p.replace(/^dsh\/client\//, ''))
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex')
/** Normalise CRLF so a Windows checkout and a git blob compare equal. */
const norm = (buf) => Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'))

function walk(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name)
		if (entry.isDirectory()) walk(p, acc, base)
		else if (entry.isFile()) acc.push(relative(base, p).split(sep).join('/'))
	}
	return acc
}

/** Junction packages are local links outside the repo; they are never part of A. */
const JUNCTIONS = new Set([
	'hmr', 'product-analytics', 'remote-connection', 'script-realm', 'script-realm-iframe',
	'ui-account-notifications', 'ui-action-cards', 'ui-agent-preset', 'ui-agent-team',
	'ui-connector-account', 'ui-creation-recommendations', 'ui-deliverables', 'ui-entry-customization',
	'ui-file-actions', 'ui-file-drag', 'ui-goal', 'ui-jobs', 'ui-open-in-app', 'ui-permission-presets',
	'ui-plan', 'ui-react', 'ui-schedule', 'ui-shortcuts', 'ui-sidebar-browser',
	'ui-sidebar-documentpreview', 'ui-sidebar-files', 'ui-skill', 'ui-subagent', 'ui-workflow-run',
])

/**
 * Only packages the sealed baseline covers are asserted. The baseline is the
 * agreed 81-package set (dsh/client/client-baseline.json); upstream ships one
 * extra package (`ui-device-info`) that DSH-IDE deliberately does not vendor.
 * Comparing against a wider set would fail on a package that is absent by
 * design, not by drift.
 */
const baselinePath = join(liveRoot, 'client-baseline.json')
let scope = null
if (existsSync(baselinePath)) {
	const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
	scope = new Set(Object.keys(baseline.packages ?? {}))
} else if (ref) {
	try {
		const buf = execFileSync('git', ['show', `${ref}:dsh/client/client-baseline.json`], {
			cwd: repoRoot, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
		})
		scope = new Set(Object.keys(JSON.parse(buf.toString('utf8')).packages ?? {}))
	} catch { /* commit A has no baseline: fall back to upstream set minus known exclusions */ }
}
/** Packages upstream ships but DSH-IDE deliberately does not vendor. */
const NOT_VENDORED = new Set(['ui-device-info'])

const problems = []
let compared = 0

// 1. Every upstream `src` file must exist and be byte-identical; no extras.
for (const pkg of readdirSync(upRoot, { withFileTypes: true })) {
	if (!pkg.isDirectory() || JUNCTIONS.has(pkg.name)) continue
	if (NOT_VENDORED.has(pkg.name)) continue
	if (scope && !scope.has(pkg.name)) continue
	const upSrc = join(upRoot, pkg.name, 'src')
	if (!existsSync(upSrc)) continue
	const upFiles = walk(upSrc)
	if (upFiles.length === 0) continue
	const seen = new Set()
	for (const rel of upFiles) {
		const target = `${pkg.name}/src/${rel}`
		const live = readAt(target)
		if (live === null) { problems.push(`missing upstream file: ${target}`); continue }
		if (sha(norm(live)) !== sha(norm(readFileSync(join(upSrc, rel))))) {
			problems.push(`differs from upstream: ${target}`)
			continue
		}
		seen.add(target)
		compared++
	}
	// Extra files under this package's src that upstream does not ship.
	for (const rel of listAt()) {
		if (!rel.startsWith(`${pkg.name}/src/`)) continue
		if (!seen.has(rel) && !upFiles.includes(rel.slice(pkg.name.length + 5))) {
			problems.push(`extra file vs upstream: ${rel}`)
		}
	}
}

// 2. No fork marker may appear anywhere in the committed/written src.
const MARKERS = ['DSH_IDE_', '__DSH_IDE_', 'isDshIdeShell', 'getFloatingPortalRoot', 'hideStrip', 'runIdeCommandAwaitAck']
const markerHits = []
for (const rel of listAt()) {
	if (!rel.includes('/src/') || JUNCTIONS.has(rel.split('/')[0])) continue
	// Same scope as the byte-compare above: only baseline packages are asserted.
	// A directory that upstream never shipped (compose-shell) is not an overlay
	// candidate at all, so its markers are not a "purity" failure.
	if (scope && !scope.has(rel.split('/')[0])) continue
	const buf = readAt(rel)
	if (buf === null) continue
	const text = buf.toString('utf8')
	for (const m of MARKERS) if (text.includes(m)) markerHits.push(`${rel}:${m}`)
}

if (problems.length || markerHits.length) {
	console.error(`check-client-pristine${ref ? ` (${ref})` : ''}: FAILED — ${problems.length} path problem(s), ${markerHits.length} marker hit(s)`)
	for (const p of problems.slice(0, 20)) console.error('  ' + p)
	for (const m of markerHits.slice(0, 20)) console.error('  ' + m)
	process.exit(1)
}
console.log(`OK pristine${ref ? ` (${ref})` : ''}: ${compared} src files equal upstream; 0 fork markers`)
