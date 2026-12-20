/**
 * Dev/build-time change detection for the DSH client tree.
 *
 * This is the single truth for "which DSH client files did DSH-IDE modify?":
 * compare the live `dsh/client/<pkg>/src/**` tree against the sealed upstream
 * baseline hashes (`dsh/client/client-baseline.json`) and the commit recorded in
 * `dsh/client/SOURCE.md`. Nothing here is shipped: the staged app carries only
 * the modified packages' `lib/**` plus a minimal `lib-manifest.json`; the
 * baseline, the overlay registry and the change report stay in the repo/.build.
 *
 * Usage:
 *   node scripts/dsh-client-delta.mjs            # write .build/dsh-client-change-report.json
 *   node scripts/dsh-client-delta.mjs --check    # also verify the overlay registry/copies
 *
 * The report name is fixed by the contract (21 §5.2 / 20 §4.5):
 * `.build/dsh-client-change-report.json`. It is gitignored and never packaged.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_REPO_ROOT = join(HERE, '..')

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

/** Every file under `dir`, as POSIX paths relative to it. */
export function walkFiles(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) walkFiles(path, acc, base)
		else if (entry.isFile()) acc.push(relative(base, path).split(sep).join('/'))
	}
	return acc
}

export function readUpstreamIdentity(sourceMdPath) {
	if (!existsSync(sourceMdPath)) {
		return { dshTag: null, dshCommit: null, dshVersion: null }
	}
	const text = readFileSync(sourceMdPath, 'utf8')
	const commit = /-\s*Commit:\s*([0-9a-f]{40})/i.exec(text)?.[1] ?? null
	const tag = /-\s*Tag:\s*(\S+)/i.exec(text)?.[1] ?? null
	return { dshTag: tag, dshCommit: commit, dshVersion: dshVersionFromTag(tag) }
}

function dshVersionFromTag(tag) {
	if (typeof tag !== 'string') return null
	const match = /^dsh-v(.+)$/i.exec(tag)
	return match?.[1] ?? null
}

function relPosix(root, abs) {
	return relative(root, abs).split(sep).join('/')
}

/**
 * Compare live `src` files with the sealed baseline.
 *
 * Returns file-level M/A/D lists and package-level `forkedPackages`; a package
 * is forked when at least one of its files was modified, added or deleted.
 */
export function detectDshClientChanges(options = {}) {
	const repoRoot = resolve(options.repoRoot ?? DEFAULT_REPO_ROOT)
	const liveRoot = resolve(options.liveRoot ?? join(repoRoot, 'dsh', 'client'))
	const baselinePath = resolve(options.baselinePath ?? join(liveRoot, 'client-baseline.json'))
	const sourceMdPath = resolve(options.sourceMdPath ?? join(liveRoot, 'SOURCE.md'))
	const identity = readUpstreamIdentity(sourceMdPath)
	const problems = []

	if (!existsSync(baselinePath)) {
		return {
			ok: false,
			identity,
			baseline: { dshTag: identity.dshTag, dshCommit: identity.dshCommit },
			modified: [],
			added: [],
			deleted: [],
			forkedPackages: [],
			cleanPackages: [],
			details: {},
			problems: [`missing baseline ${relPosix(repoRoot, baselinePath)} (run node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --seal)`],
		}
	}

	let baseline
	try {
		baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
	} catch (error) {
		problems.push(`baseline is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
		baseline = { packages: {} }
	}
	if (baseline.surface !== 'src') {
		problems.push(`baseline surface is ${String(baseline.surface ?? '(none)')}, expected src`)
	}
	if (identity.dshCommit === null) {
		problems.push('dsh/client/SOURCE.md records no upstream commit')
	} else if (baseline.dshCommit !== identity.dshCommit) {
		problems.push(
			`baseline commit ${String(baseline.dshCommit ?? '(none)')} does not match SOURCE.md commit ${identity.dshCommit}`,
		)
	}

	const modified = []
	const added = []
	const deleted = []
	const forkedPackages = new Set()
	const details = {}
	const baselinePackages = baseline.packages ?? {}

	for (const [pkg, entry] of Object.entries(baselinePackages)) {
		const files = entry?.files ?? {}
		const sealed = new Set()
		for (const [rel, expectedSha] of Object.entries(files)) {
			sealed.add(rel)
			const live = join(liveRoot, pkg, rel)
			const display = `${pkg}/${rel}`
			if (!existsSync(live)) {
				deleted.push(display)
				forkedPackages.add(pkg)
				details[display] = { class: 'delete', baselineSha256: expectedSha, overlaySha256: null }
				continue
			}
			const liveSha = sha256(live)
			if (liveSha !== expectedSha) {
				modified.push(display)
				forkedPackages.add(pkg)
				details[display] = { class: 'patch', baselineSha256: expectedSha, overlaySha256: liveSha }
			}
		}
		for (const rel of walkFiles(join(liveRoot, pkg, 'src'))) {
			const key = `src/${rel}`
			if (sealed.has(key)) continue
			const display = `${pkg}/${key}`
			added.push(display)
			forkedPackages.add(pkg)
			details[display] = {
				class: 'fork',
				baselineSha256: null,
				overlaySha256: sha256(join(liveRoot, pkg, key)),
			}
		}
	}

	// A package directory present in dsh/client but absent from the baseline means
	// the baseline is stale or extra packages were dropped in by hand. Both make
	// the split untrustworthy; report instead of silently classifying as clean.
	for (const name of readdirSync(liveRoot, { withFileTypes: true })) {
		if (!name.isDirectory()) continue
		if (!existsSync(join(liveRoot, name.name, 'package.json'))) continue
		if (baselinePackages[name.name] === undefined) {
			problems.push(`live package dsh/client/${name.name} is absent from the sealed baseline (re-seal the baseline)`)
		}
	}

	const cleanPackages = Object.keys(baselinePackages)
		.filter((pkg) => !forkedPackages.has(pkg))
		.sort()
	const sortedForked = [...forkedPackages].sort()

	return {
		ok: problems.length === 0,
		identity,
		baseline: { dshTag: baseline.dshTag ?? identity.dshTag, dshCommit: baseline.dshCommit ?? identity.dshCommit },
		livePackages: Object.keys(baselinePackages).length,
		modified: modified.sort(),
		added: added.sort(),
		deleted: deleted.sort(),
		forkedPackages: sortedForked,
		cleanPackages,
		details,
		problems,
	}
}

/**
 * Verify the derived overlay registry and overlay copies against a live diff.
 * Any drift is a hard failure: a stale registry would make build/stage classify
 * a modified package as `host` and silently replace our code with the Host's.
 */
export function verifyOverlayRegistry(diff, options = {}) {
	const repoRoot = resolve(options.repoRoot ?? DEFAULT_REPO_ROOT)
	const registryPath = resolve(options.registryPath ?? join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json'))
	const overlayRoot = resolve(options.overlayRoot ?? join(repoRoot, 'dsh', 'ide-overlays', 'client'))
	const problems = []

	if (!existsSync(registryPath)) {
		return [`missing overlay registry ${relPosix(repoRoot, registryPath)} (run node scripts/gen-client-overlays.mjs)`]
	}
	let registry
	try {
		registry = JSON.parse(readFileSync(registryPath, 'utf8'))
	} catch (error) {
		return [`overlay registry is not valid JSON: ${error instanceof Error ? error.message : String(error)}`]
	}
	if (registry.surface !== 'src') problems.push(`overlay registry surface is ${String(registry.surface ?? '(none)')}, expected src`)
	if (diff.identity.dshCommit !== null && registry.dshCommit !== diff.identity.dshCommit) {
		problems.push(`overlay registry commit ${String(registry.dshCommit ?? '(none)')} does not match SOURCE.md commit ${diff.identity.dshCommit}`)
	}

	const expected = new Map(Object.entries(diff.details))
	const registered = new Map()
	for (const [pkg, entry] of Object.entries(registry.packages ?? {})) {
		for (const [rel, row] of Object.entries(entry?.files ?? {})) {
			registered.set(`${pkg}/${rel}`, row)
		}
	}

	for (const [display, want] of expected) {
		const row = registered.get(display)
		if (row === undefined) {
			problems.push(`overlay registry misses ${display} (${want.class})`)
			continue
		}
		if (row.class !== want.class) {
			problems.push(`overlay registry class for ${display} is ${String(row.class)}, expected ${want.class}`)
		}
		if ((row.baselineSha256 ?? null) !== want.baselineSha256) {
			problems.push(`overlay registry baselineSha256 stale for ${display}`)
		}
		if ((row.overlaySha256 ?? null) !== want.overlaySha256) {
			problems.push(`overlay registry overlaySha256 stale for ${display}`)
		}
		if (want.class === 'delete') {
			if (existsSync(join(overlayRoot, display))) {
				problems.push(`stale overlay copy present for deleted file ${display}`)
			}
		} else {
			const copy = join(overlayRoot, display)
			if (!existsSync(copy)) {
				problems.push(`missing overlay copy for ${display}`)
			} else if (sha256(copy) !== want.overlaySha256) {
				problems.push(`overlay copy differs from live source for ${display}`)
			}
		}
	}

	for (const [display, row] of registered) {
		if (!expected.has(display)) {
			problems.push(`stale overlay registry row ${display} (${String(row.class)}) — live tree matches baseline`)
		}
	}

	for (const rel of walkFiles(overlayRoot)) {
		if (!registered.has(rel)) problems.push(`stale overlay file ${rel}`)
	}

	return problems
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
	const check = process.argv.includes('--check')
	const repoRoot = process.env.DSH_IDE_REPO_ROOT ?? DEFAULT_REPO_ROOT
	const diff = detectDshClientChanges({ repoRoot })
	const problems = [...diff.problems]
	if (check) problems.push(...verifyOverlayRegistry(diff, { repoRoot }))
	const report = {
		schema: 1,
		generatedAt: new Date().toISOString(),
		method: 'scripts/dsh-client-delta.mjs',
		...diff,
		problems,
		ok: problems.length === 0,
	}
	const reportPath = join(repoRoot, '.build', 'dsh-client-change-report.json')
	mkdirSync(dirname(reportPath), { recursive: true })
	writeFileSync(reportPath, `${JSON.stringify(report, null, '\t')}\n`, 'utf8')
	console.log(
		`dsh-client-delta: ${diff.forkedPackages.length} forked package(s), ` +
		`${diff.modified.length} modified + ${diff.added.length} added + ${diff.deleted.length} deleted file(s) ` +
		`(baseline ${String(diff.baseline.dshTag ?? '(no tag)')} ${String(diff.baseline.dshCommit ?? '').slice(0, 12)})`,
	)
	console.log(`report: ${relPosix(repoRoot, reportPath)}`)
	if (problems.length > 0) {
		console.error(`dsh-client-delta: ${problems.length} problem(s):`)
		for (const problem of problems.slice(0, 30)) console.error(`  ${problem}`)
		if (problems.length > 30) console.error(`  … ${problems.length - 30} more`)
		process.exit(1)
	}
	console.log(check ? 'dsh-client-delta: OK (baseline + overlay registry in sync)' : 'dsh-client-delta: OK')
}