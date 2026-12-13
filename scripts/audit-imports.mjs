#!/usr/bin/env node
/**
 * `audit-imports` — every relative `import ... from './x.js'` in `src/vs` must
 * resolve to a real file.
 *
 * Why this exists: `typecheck-client` cannot run on this machine (`electron` and
 * `original-fs` types are not installed, so the whole electron-main layer reports
 * ~349 pre-existing errors and drowns any real signal). A structural deletion
 * like R-20 has exactly one failure mode that matters — a dangling relative
 * import — and that is decidable without types.
 *
 * Resolution rules mirror TS: `./x.js` may mean `x.ts`, `x.tsx`, `x.d.ts`, or a
 * directory with `index.ts`. `?raw` / `?worker` suffixes are stripped.
 *
 * Usage:
 *   node scripts/audit-imports.mjs                  # whole src/vs
 *   node scripts/audit-imports.mjs --under <dir>    # one subtree
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function arg(name, fallback) {
	const i = process.argv.indexOf(name)
	return i >= 0 ? process.argv[i + 1] : fallback
}
const under = arg('--under', 'src/vs')
const root = join(repoRoot, under)

function walk(dir, acc = []) {
	if (!existsSync(dir)) return acc
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if (e.name === 'node_modules' || e.name === '.git') continue
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, acc)
		else if (/\.(ts|tsx)$/.test(e.name)) acc.push(p)
	}
	return acc
}

const CANDIDATE_SUFFIXES = ['', '.ts', '.tsx', '.d.ts']

function resolves(specifier, fromFile) {
	const bare = specifier.replace(/\?(raw|worker|url)$/, '')
	if (!bare.startsWith('.')) return true // package import, out of scope
	const base = resolve(dirname(fromFile), bare)
	// `./x.js` -> try x.js as-is, then the TS sources that compile to x.js
	const withoutJs = base.replace(/\.js$/, '')
	for (const suffix of CANDIDATE_SUFFIXES) {
		for (const target of [base, withoutJs]) {
			const candidate = suffix === '' ? target : `${target}${suffix}`
			if (existsSync(candidate) && statSync(candidate).isFile()) return true
			if (existsSync(candidate) && statSync(candidate).isDirectory()) {
				for (const idx of ['index.ts', 'index.tsx', 'index.d.ts']) {
					if (existsSync(join(candidate, idx))) return true
				}
			}
		}
	}
	return false
}

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g
const SIDE_EFFECT_RE = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g

const problems = []
let files = 0
let specifiers = 0
for (const file of walk(root)) {
	files++
	const text = readFileSync(file, 'utf8')
	const specs = new Set()
	for (const re of [IMPORT_RE, SIDE_EFFECT_RE]) {
		re.lastIndex = 0
		let m
		while ((m = re.exec(text)) !== null) specs.add(m[1])
	}
	for (const spec of specs) {
		if (!spec.startsWith('.')) continue
		specifiers++
		if (!resolves(spec, file)) {
			problems.push(`${relative(repoRoot, file).replace(/\\/g, '/')} -> ${spec}`)
		}
	}
}

if (problems.length) {
	console.error(`audit-imports: ${problems.length} dangling relative import(s) under ${under}`)
	for (const p of problems.slice(0, 40)) console.error('  ' + p)
	process.exit(1)
}
console.log(`audit-imports: OK ${files} file(s), ${specifiers} relative import(s) all resolve (under ${under})`)
