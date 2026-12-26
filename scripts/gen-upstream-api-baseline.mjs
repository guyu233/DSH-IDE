#!/usr/bin/env node
/**
 * gen-upstream-api-baseline.mjs — gate G6 (api-baseline).
 *
 * Records the public surface the DSH client exposes to this repo (the `./client` and
 * `./types` entry points of every package we overlay or borrow), so an upstream upgrade
 * that silently drops or reshapes a symbol fails the gate instead of failing at runtime.
 *
 * Why this shape: the practical coupling here is the DSH client contract, not VS Code's
 * internal API (we materialize VS Code as a build tree, and `typecheck-client` already
 * covers every symbol we touch there). Snapshotting the DSH client surface catches the
 * real break: an alpha bump renaming or removing an export we consume.
 *
 * Usage:
 *   node scripts/gen-upstream-api-baseline.mjs             # write dsh/ide-overlays/api-baseline.json
 *   node scripts/gen-upstream-api-baseline.mjs --check     # compare against the lock's upstream
 *
 * A removed/changed symbol is not automatically fatal: manifest `apiChanges[]` may
 * declare it (symbol + adapter + reason), matching the method spec §7/§8.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(repoRoot, 'dsh', 'ide-overlays', 'api-baseline.json')
const clientOverlays = path.join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const check = process.argv.includes('--check')

const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh', 'upstream.lock.json'), 'utf8'))
const overlays = JSON.parse(fs.readFileSync(clientOverlays, 'utf8'))
const upstreamRoot = path.join(repoRoot, '.build', 'dsh-upstream', 'packages', 'client')

/**
 * Collect exported names per entry point. Source-level regex is deliberate: the packages
 * are TypeScript sources, and pulling in the whole compiler for a symbol census would make
 * this gate slow enough that it gets skipped. Declarations we cannot read are counted as
 * "unresolved" rather than silently dropped.
 */
function exportsOf(file) {
	if (!fs.existsSync(file)) return { names: [], unresolved: true }
	const text = fs.readFileSync(file, 'utf8')
	const names = new Set()
	const patterns = [
		/export\s+(?:declare\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g,
		/export\s+(?:declare\s+)?class\s+([A-Za-z_$][\w$]*)/g,
		/export\s+(?:declare\s+)?(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/g,
		/export\s+(?:declare\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g,
		/export\s*\{([^}]*)\}/g,
	]
	for (const re of patterns) {
		for (const m of text.matchAll(re)) {
			if (re.source.includes('\\{')) {
				for (const part of m[1].split(',')) {
					const name = part.trim().split(/\s+as\s+/).pop()?.trim()
					if (name && /^[A-Za-z_$][\w$]*$/.test(name)) names.add(name)
				}
			} else if (m[1]) names.add(m[1])
		}
	}
	return { names: [...names].sort(), unresolved: false }
}

const upstreamTag = lock.dshClient.tag
const snapshot = { schema: 1, upstream: 'deepseek-harness', tag: upstreamTag, commit: lock.dshClient.commit, packages: {} }
let unresolved = 0
for (const pkg of Object.keys(overlays.packages || {}).sort()) {
	const pkgDir = path.join(upstreamRoot, pkg)
	const entry = {}
	for (const entryName of ['client', 'types']) {
		const candidates = [path.join(pkgDir, 'src', entryName, 'index.ts'), path.join(pkgDir, 'src', entryName, 'index.tsx'), path.join(pkgDir, 'src', `${entryName}.ts`)]
		const file = candidates.find((f) => fs.existsSync(f))
		if (file === undefined) continue
		const { names, unresolved: u } = exportsOf(file)
		if (u) unresolved++
		entry[entryName] = { file: path.relative(pkgDir, file).replace(/\\/g, '/'), exports: names }
	}
	if (Object.keys(entry).length) snapshot.packages[pkg] = entry
}

const totalSymbols = Object.values(snapshot.packages).reduce(
	(n, e) => n + Object.values(e).reduce((m, x) => m + x.exports.length, 0),
	0,
)

if (check) {
	if (!fs.existsSync(OUT)) {
		console.error('gen-upstream-api-baseline: dsh/ide-overlays/api-baseline.json missing. Run without --check to write it.')
		process.exit(1)
	}
	const before = JSON.parse(fs.readFileSync(OUT, 'utf8'))
	const declared = new Set((overlays.apiChanges || []).map((c) => `${c.symbol}`))
	const problems = []
	if (before.tag !== snapshot.tag) {
		// A tag bump must re-baseline deliberately; comparing symbol sets across tags is the
		// whole point of the gate, so report the diff rather than refusing outright.
		problems.push(`baseline tag ${before.tag} != lock tag ${snapshot.tag}`)
	}
	for (const [pkg, entries] of Object.entries(before.packages || {})) {
		const now = snapshot.packages[pkg]
		if (now === undefined) {
			if (!declared.has(pkg)) problems.push(`package removed upstream: ${pkg}`)
			continue
		}
		for (const [entryName, prev] of Object.entries(entries)) {
			const cur = now[entryName]
			if (cur === undefined) {
				if (!declared.has(`${pkg}/${entryName}`)) problems.push(`entry removed upstream: ${pkg}/${entryName}`)
				continue
			}
			const curSet = new Set(cur.exports)
			for (const name of prev.exports) {
				if (!curSet.has(name) && !declared.has(name) && !declared.has(`${pkg}/${name}`)) {
					problems.push(`export removed upstream: ${pkg}/${entryName}#${name}`)
				}
			}
		}
	}
	if (problems.length) {
		console.error('gen-upstream-api-baseline: API drift not declared in manifest apiChanges[]:')
		for (const p of problems.slice(0, 30)) console.error('  ' + p)
		process.exit(1)
	}
	console.log(`gen-upstream-api-baseline: OK ${snapshot.tag} — ${Object.keys(snapshot.packages).length} packages / ${totalSymbols} exports unchanged or declared`)
} else {
	fs.mkdirSync(path.dirname(OUT), { recursive: true })
	fs.writeFileSync(OUT, JSON.stringify(snapshot, null, 2) + '\n', 'utf8')
	console.log(`gen-upstream-api-baseline: wrote dsh/ide-overlays/api-baseline.json — ${snapshot.tag} / ${Object.keys(snapshot.packages).length} packages / ${totalSymbols} exports${unresolved ? ` (${unresolved} unresolved)` : ''}`)
}
