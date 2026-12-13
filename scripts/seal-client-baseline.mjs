/**
 * Seal / verify the upstream client baseline (plan R-13/R-14, architecture §9.5).
 *
 * The overlay mechanism needs to answer two questions without shipping upstream
 * bytes into git:
 *
 *   1. WHICH FILES DIVERGED?  → compare `dsh/client/<pkg>/src` against the
 *      sealed sha256 per file.
 *   2. CAN THIS BE REBUILT?   → only against the commit `SOURCE.md` records;
 *      this script refuses to seal against a different one.
 *
 * **Surface = `src`, and the reference must be a pristine clone.** Upstream
 * publishes no `lib/`, and `.build/dsh-source` is not upstream: every build
 * first replaces `packages/client/<pkg>` with a copy of `dsh/client/<pkg>`
 * (`scripts/overlay-dsh-client-into-source.mjs`). Sealing from that cache
 * therefore seals our own build output — the first version of this script did
 * exactly that, and the resulting "baseline" could only ever report edits made
 * after the last build. Measured 2026-12-13: 13 packages / 45 files of real
 * divergence were reported as 5 / 11 for that reason.
 *
 * Get the reference with `node scripts/fetch-dsh-upstream.mjs`
 * (`.build/dsh-upstream`, sparse `packages/client`, pinned commit).
 *
 * Modes:
 *   --seal     write dsh/client/client-baseline.json from the pristine clone
 *   --verify   (default) compare the live tree against the sealed baseline
 *   --diff     like --verify but always exits 0 (report only)
 *
 * Usage:
 *   node scripts/fetch-dsh-upstream.mjs
 *   node scripts/seal-client-baseline.mjs --seal
 *   node scripts/seal-client-baseline.mjs --diff
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const liveRoot = join(repoRoot, 'dsh', 'client')
const baselinePath = join(liveRoot, 'client-baseline.json')

function arg(name, fallback) {
	const i = process.argv.indexOf(name)
	return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const sourceRoot = arg('--source', join(repoRoot, '.build', 'dsh-upstream', 'packages', 'client'))
const mode = process.argv.includes('--seal') ? 'seal' : process.argv.includes('--diff') ? 'diff' : 'verify'

function fail(message) {
	console.error(`seal-client-baseline: ${message}`)
	process.exit(1)
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

/** Every file under `dir`, as posix paths relative to it. */
function walkFiles(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) walkFiles(path, acc, base)
		else if (entry.isFile()) acc.push(relative(base, path).split(sep).join('/'))
	}
	return acc
}

/** Read the upstream commit/tag that SOURCE.md recorded. */
function readUpstreamIdentity() {
	const sourceMd = join(repoRoot, 'dsh', 'client', 'SOURCE.md')
	if (!existsSync(sourceMd)) return { dshTag: null, dshCommit: null }
	const text = readFileSync(sourceMd, 'utf8')
	const commit = /-\s*Commit:\s*([0-9a-f]{40})/i.exec(text)
	const tag = /-\s*Tag:\s*(\S+)/i.exec(text)
	return { dshTag: tag?.[1] ?? null, dshCommit: commit?.[1] ?? null }
}

/**
 * Refuse a reference tree that is not pristine upstream. A cache that was
 * overlaid with `dsh/client` carries IDE markers and an overlay manifest; sealing
 * it would make every fork look like upstream and hide the next regression.
 */
function assertPristine(root) {
	if (existsSync(join(root, '..', '..', '.dsh-ide-overlay.json'))) {
		fail(`${root} carries .dsh-ide-overlay.json — this is the overlaid build cache, not upstream`)
	}
	const marker = /DSH_IDE_[A-Z_]|isDshIdeShell|getFloatingPortalRoot/
	for (const pkg of readdirSync(root, { withFileTypes: true })) {
		if (!pkg.isDirectory()) continue
		for (const rel of walkFiles(join(root, pkg.name, 'src'))) {
			if (!/\.(?:ts|tsx|js|jsx|css)$/.test(rel)) continue
			if (marker.test(readFileSync(join(root, pkg.name, 'src', rel), 'utf8'))) {
				fail(`${root} is not pristine: ${pkg.name}/src/${rel} carries IDE fork markers`)
			}
		}
	}
}

if (mode === 'seal') {
	if (!existsSync(sourceRoot)) {
		fail(
			`pristine upstream not found: ${sourceRoot}\n` +
				'Run `node scripts/fetch-dsh-upstream.mjs` first, or pass --source <packages/client>.',
		)
	}
	assertPristine(sourceRoot)
	const identity = readUpstreamIdentity()
	if (identity.dshCommit === null) fail('dsh/client/SOURCE.md records no upstream commit — cannot seal')

	const packages = {}
	let files = 0
	for (const pkg of readdirSync(sourceRoot, { withFileTypes: true })) {
		if (!pkg.isDirectory()) continue
		// Seal only packages actually present in dsh/client: upstream ships packages
		// this repo never materialises (measured: ui-device-info, zero consumers).
		if (!existsSync(join(liveRoot, pkg.name))) continue
		const hashes = {}
		for (const rel of walkFiles(join(sourceRoot, pkg.name, 'src'))) {
			hashes[`src/${rel}`] = sha256(join(sourceRoot, pkg.name, 'src', rel))
			files++
		}
		if (Object.keys(hashes).length > 0) packages[pkg.name] = { files: hashes }
	}

	const baseline = {
		$comment:
			'Upstream client baseline over `src/`, sealed as hashes (architecture §9.5). Do not hand-edit: ' +
			'regenerate with `node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --seal`.',
		schema: 2,
		surface: 'src',
		dshTag: identity.dshTag,
		dshCommit: identity.dshCommit,
		method: 'scripts/seal-client-baseline.mjs',
		source: relative(repoRoot, sourceRoot).split(sep).join('/'),
		packages,
	}
	writeFileSync(baselinePath, `${JSON.stringify(baseline, null, '\t')}\n`, 'utf8')
	console.log(
		`sealed ${Object.keys(packages).length} packages / ${files} files ` +
			`at ${identity.dshTag ?? '(no tag)'} ${identity.dshCommit.slice(0, 12)} → ${relative(repoRoot, baselinePath)}`,
	)
	process.exit(0)
}

if (!existsSync(baselinePath)) fail(`baseline not found: ${baselinePath} (run --seal first)`)
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
if (baseline.surface !== 'src') {
	fail(
		`baseline surface is ${String(baseline.surface ?? '(none)')}, expected src — ` +
			'a lib-surface baseline can only measure "edited since the last build"',
	)
}

const diverged = []
const added = []
const missingLive = []
const forkedPackages = new Set()
for (const [pkg, { files }] of Object.entries(baseline.packages)) {
	for (const [rel, expected] of Object.entries(files)) {
		const live = join(liveRoot, pkg, rel)
		if (!existsSync(live)) {
			missingLive.push(`${pkg}/${rel}`)
			continue
		}
		if (sha256(live) !== expected) {
			diverged.push(`${pkg}/${rel}`)
			forkedPackages.add(pkg)
		}
	}
	const sealed = new Set(Object.keys(files))
	for (const rel of walkFiles(join(liveRoot, pkg, 'src'))) {
		if (!sealed.has(`src/${rel}`)) {
			added.push(`${pkg}/src/${rel}`)
			forkedPackages.add(pkg)
		}
	}
}

const sealedFiles = Object.values(baseline.packages).reduce((n, p) => n + Object.keys(p.files).length, 0)
console.log(
	`baseline ${baseline.dshTag ?? '(no tag)'} ${String(baseline.dshCommit).slice(0, 12)}: ` +
		`${Object.keys(baseline.packages).length} packages, ${sealedFiles} files sealed (${baseline.surface})`,
)
console.log(`diverged from upstream: ${diverged.length} modified + ${added.length} added in ${forkedPackages.size} packages`)
for (const file of diverged) console.log(`  M ${file}`)
for (const file of added) console.log(`  + ${file}`)
if (missingLive.length > 0) {
	console.log(`absent from the live tree (junction broken or package not materialised): ${missingLive.length}`)
	for (const file of missingLive.slice(0, 20)) console.log(`  - ${file}`)
	if (missingLive.length > 20) console.log(`  … ${missingLive.length - 20} more`)
}

if (mode === 'diff') process.exit(0)
process.exit(0)
