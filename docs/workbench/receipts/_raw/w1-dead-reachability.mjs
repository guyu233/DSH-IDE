/**
 * W1-DEAD static reachability (scan-only; do not delete).
 * Entries: index.js, catalog/client.js, scripts/dsh-ide-open.mjs
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../dsh-ide-plugin')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const walk = (dir, acc = []) => {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) {
			if (['node_modules', 'dist'].includes(e.name)) continue
			walk(p, acc)
		} else if (/\.(mjs|js)$/.test(e.name)) acc.push(p)
	}
	return acc
}

const all = walk(root)
const runtime = all.filter((f) => !f.includes(join(root, 'scripts') + sep))
const scripts = all.filter((f) => f.includes(join(root, 'scripts') + sep))

function localSpecs(src) {
	const specs = []
	for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s+[\s\S]*?\sfrom\s*['"]([^'"]+)['"]/g)) {
		specs.push(m[1])
	}
	for (const m of src.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)) {
		specs.push(m[1])
	}
	for (const m of src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) {
		specs.push(m[1])
	}
	return specs.filter((s) => s.startsWith('.'))
}

function resolveSpec(from, spec) {
	const p = resolve(dirname(from), spec)
	return existsSync(p) ? p : null
}

function reachable(entries) {
	const seen = new Set()
	const stack = [...entries]
	while (stack.length) {
		const file = stack.pop()
		if (seen.has(file) || !existsSync(file)) continue
		seen.add(file)
		const src = readFileSync(file, 'utf8')
		for (const spec of localSpecs(src)) {
			const t = resolveSpec(file, spec)
			if (t) stack.push(t)
		}
	}
	return seen
}

const entryIndex = join(root, 'index.js')
const entryClient = join(root, 'catalog/client.js')
const entryCli = join(root, 'scripts/dsh-ide-open.mjs')

const fromIndex = reachable([entryIndex])
const fromClient = reachable([entryClient])
const fromCli = reachable([entryCli])
const fromAll = reachable([entryIndex, entryClient, entryCli])

const rel = (f) => relative(root, f).split(sep).join('/')
const size = (f) => {
	try {
		return statSync(f).size
	} catch {
		return 0
	}
}

function covered(modulePath) {
	return (pkg.files ?? []).some((glob) => {
		if (glob.endsWith('/**')) return modulePath.startsWith(glob.slice(0, -2))
		if (glob.includes('*')) {
			const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
			return new RegExp('^' + escaped + '$').test(modulePath)
		}
		return glob === modulePath
	})
}

const unreachableRuntime = runtime
	.filter((f) => !fromAll.has(f))
	.map((f) => ({ path: rel(f), bytes: size(f) }))
	.sort((a, b) => b.bytes - a.bytes)

const onlyClient = [...fromClient].filter((f) => !fromIndex.has(f) && !fromCli.has(f)).map(rel)
const onlyCli = [...fromCli].filter((f) => !fromIndex.has(f) && !fromClient.has(f)).map(rel)
const onlyIndex = [...fromIndex].filter((f) => !fromClient.has(f) && !fromCli.has(f)).map(rel)

const runtimeNotInFiles = runtime.map(rel).filter((m) => !covered(m))
const reachableNotInFiles = [...fromAll].map(rel).filter((m) => !covered(m) && !m.startsWith('scripts/'))
const inFilesUnreachable = runtime
	.map((f) => ({ path: rel(f), bytes: size(f) }))
	.filter((row) => covered(row.path) && !fromAll.has(join(root, ...row.path.split('/'))))

// Dynamic import sites (blind spots for static graph)
const dynSites = []
for (const f of [...runtime, entryCli]) {
	const src = readFileSync(f, 'utf8')
	for (const m of src.matchAll(/\bimport\(\s*([^)]+)\)/g)) {
		const arg = m[1].trim()
		if (!/^['"]/.test(arg)) {
			dynSites.push({ path: rel(f), arg: arg.slice(0, 80) })
		}
	}
}

// Bare peer imports
const peers = Object.keys(pkg.peerDependencies ?? {})
const peerHits = Object.fromEntries(peers.map((p) => [p, []]))
for (const f of all) {
	const src = readFileSync(f, 'utf8')
	for (const p of peers) {
		if (src.includes(p)) peerHits[p].push(rel(f))
	}
}

// Barrel-ish: re-export from relative
const barrels = []
for (const f of runtime) {
	const src = readFileSync(f, 'utf8')
	const reExports = [...src.matchAll(/export\s+(?:\*|\{[^}]+\})\s+from\s+['"](\.[^'"]+)['"]/g)].map((m) => m[1])
	if (reExports.length) {
		barrels.push({ path: rel(f), reExports, bytes: size(f) })
	}
}

// Script inventory (dev-only vs shipped)
const shippedCli = 'scripts/dsh-ide-open.mjs'
const scriptRows = scripts
	.map((f) => ({ path: rel(f), bytes: size(f), shipped: rel(f) === shippedCli }))
	.sort((a, b) => b.bytes - a.bytes)

const runtimeSizes = runtime
	.map((f) => ({ path: rel(f), bytes: size(f), reachable: fromAll.has(f), covered: covered(rel(f)) }))
	.sort((a, b) => b.bytes - a.bytes)

const scriptsTotalBytes = scriptRows.reduce((s, r) => s + r.bytes, 0)
const probeBytes = scriptRows.filter((r) => r.path.includes('probe-')).reduce((s, r) => s + r.bytes, 0)
const nonShippedScriptBytes = scriptRows.filter((r) => !r.shipped).reduce((s, r) => s + r.bytes, 0)

console.log(
	JSON.stringify(
		{
			counts: {
				runtime: runtime.length,
				scripts: scripts.length,
				fromIndex: fromIndex.size,
				fromClient: fromClient.size,
				fromCli: fromCli.size,
				fromAll: fromAll.size,
				unreachableRuntime: unreachableRuntime.length,
				dependenciesField: pkg.dependencies ?? null,
				peerCount: peers.length,
			},
			unreachableRuntime,
			onlyClient,
			onlyCli,
			onlyIndexCount: onlyIndex.length,
			runtimeNotInFiles,
			reachableNotInFiles,
			inFilesUnreachable,
			dynSites,
			peerHits,
			barrels,
			runtimeTopBySize: runtimeSizes.slice(0, 20),
			scriptSummary: {
				total: scriptRows.length,
				totalBytes: scriptsTotalBytes,
				probeBytes,
				nonShippedScriptBytes,
				shipped: scriptRows.filter((r) => r.shipped),
				helpers: scriptRows.filter((r) => !r.shipped && !r.path.includes('probe-')),
				largestProbes: scriptRows.filter((r) => r.path.includes('probe-')).slice(0, 10),
			},
		},
		null,
		2,
	),
)
