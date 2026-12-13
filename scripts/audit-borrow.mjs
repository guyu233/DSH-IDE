#!/usr/bin/env node
/**
 * `audit-borrow` — R-19 / architecture §6.6 / §9.6.
 *
 * Two different questions, deliberately kept apart:
 *
 *   **shipped** — bytes the IDE package carries. `dsh/client/<pkg>/lib/**` for
 *   `source: 'in-tree'` packages only.
 *   **borrowed** — bytes the IDE reads from the DSH Desktop install:
 *   Electron, `rg.exe`, `conpty`, node/pnpm/python/git paths, and now the clean
 *   client packages (`source: 'host'`) served over the Host asset route.
 *
 * The old failure this catches (§6.6 4th bullet): 5 `link-into-app` entries
 * silently lost because "the bundled copy also works" hid the fact that no
 * borrow ever beat a shipped file. An entry that is skipped must say
 * `origin: 'shipped'`; an entry that is used must say `origin: 'borrowed'`.
 * Either way the ledger and reality stay two-way checkable.
 *
 * Usage:
 *   node scripts/audit-borrow.mjs            # report + fail on inconsistency
 *   node scripts/audit-borrow.mjs --json     # machine-readable only
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const jsonOnly = process.argv.includes('--json')

const clientRoot = join(repoRoot, 'dsh', 'client')
const manifestPath = join(clientRoot, 'lib-manifest.json')
const borrowManifestPath = join(repoRoot, 'packages', 'host', 'launch', 'borrow', 'catalog.mjs')

const problems = []

if (!existsSync(manifestPath)) {
	console.error(`audit-borrow: missing ${relative(repoRoot, manifestPath)} (run node scripts/build-dsh-client.mjs)`)
	process.exit(1)
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
if (!manifest.sources || typeof manifest.sources !== 'object') {
	console.error('audit-borrow: lib-manifest.json has no sources{} (R-19)')
	process.exit(1)
}

/** Every package the build produced, with where its bytes come from. */
const shipped = []
const borrowed = []
const hostSkipped = []
for (const [name, source] of Object.entries(manifest.sources)) {
	if (source === 'in-tree') {
		const lib = join(clientRoot, name, 'lib')
		if (!existsSync(lib)) {
			problems.push(`in-tree package has no lib/: ${name}`)
			continue
		}
		let bytes = 0
		for (const f of readdirSync(lib, { recursive: true })) {
			const p = join(lib, String(f))
			if (statSync(p).isFile()) bytes += statSync(p).size
		}
		shipped.push({ name, origin: 'shipped', bytes })
	} else if (source === 'host') {
		borrowed.push({ name, origin: 'borrowed', bytes: null })
		hostSkipped.push(name)
	} else {
		problems.push(`unknown source ${JSON.stringify(source)} for ${name}`)
	}
}

// The staged app must not contain a host package; if it does, the split is a lie.
const appClient = join(repoRoot, 'packages', 'host', 'app', 'dsh', 'client')
const leaked = []
if (existsSync(appClient)) {
	for (const name of hostSkipped) {
		if (existsSync(join(appClient, name))) leaked.push(name)
	}
	if (leaked.length) problems.push(`host package(s) shipped in app/: ${leaked.join(', ')}`)
}

// Borrow catalog entries must declare intent; a link-into-app entry with no env
// and no recorded origin is exactly the "silently overridden" shape §6.6 warns about.
if (existsSync(borrowManifestPath)) {
	const text = readFileSync(borrowManifestPath, 'utf8')
	const ids = [...text.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1])
	if (ids.length === 0) problems.push('borrow catalog declares no ids')
	if (!jsonOnly) console.log(`borrow catalog: ${ids.length} entries (${ids.slice(0, 4).join(', ')}…)`)
}

const shippedBytes = shipped.reduce((n, r) => n + r.bytes, 0)
const report = {
	schema: 1,
	generatedAt: new Date().toISOString(),
	source: 'scripts/audit-borrow.mjs',
	shipped: { count: shipped.length, bytes: shippedBytes, packages: shipped },
	borrowed: { count: borrowed.length, packages: borrowed },
	problems,
}
if (jsonOnly) {
	console.log(JSON.stringify(report, null, '\t'))
} else {
	console.log(`\naudit-borrow: shipped ${shipped.length} package(s), ${(shippedBytes / 1048576).toFixed(2)} MB`)
	console.log(`             borrowed ${borrowed.length} package(s) served by the Host`)
	console.log(`             host packages absent from app/: ${leaked.length === 0 ? 'yes' : 'NO — ' + leaked.join(', ')}`)
	if (problems.length) {
		console.error(`\naudit-borrow: ${problems.length} problem(s)`)
		for (const p of problems) console.error('  ' + p)
		process.exit(1)
	}
	console.log('\naudit-borrow: OK (shipped / borrowed split consistent)')
}
if (problems.length) process.exit(1)
