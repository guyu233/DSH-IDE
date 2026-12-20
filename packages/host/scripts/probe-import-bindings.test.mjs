#!/usr/bin/env node
/**
 * Every named import must resolve to a real export of its target module.
 *
 * ESM resolves named bindings at link time, so a stale `import { X } from
 * './y.mjs'` is not a runtime error — the whole module fails to load and
 * anything that imports it dies with a SyntaxError before a single line runs.
 * That is how the shipped PATH helper `scripts/dsh-ide-open.mjs` (invoked by
 * the `dsh-ide.cmd` shim) broke when `INSTALL_INCOMPLETE` moved from
 * install-prepare.mjs to ready-stamp.mjs.
 *
 * This probe links nothing and executes nothing: it reads each module, collects
 * the names its target actually exports (following `export * from`), and
 * asserts every imported name is among them. Probe-time importing is unsafe
 * here because shipped entry helpers spawn the IDE at module scope.
 */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const repoScripts = join(pluginRoot, '..', 'scripts')

function walk(dir, out = []) {
	if (!existsSync(dir)) return out
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'out') continue
		// Stage-6: probe-boundary-lint writes these transient, deliberately broken
		// fixtures for the duration of its own run (parallel-safe probe line).
		if (entry.name.startsWith('__boundaryLintCounterexample')) continue
		const full = join(dir, entry.name)
		if (entry.isDirectory()) walk(full, out)
		else if (/\.(m?js)$/.test(entry.name)) out.push(full)
	}
	return out
}

const files = [...walk(pluginRoot), ...walk(repoScripts)]

function resolveSpec(from, spec) {
	if (!spec.startsWith('.')) return null
	const p = resolve(dirname(from), spec)
	for (const candidate of [p, `${p}.js`, `${p}.mjs`, join(p, 'index.js'), join(p, 'index.mjs')]) {
		if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
	}
	return null
}

const exportCache = new Map()

/** Names a module exports, following `export * from` chains. */
function exportedNames(file, seen = new Set()) {
	if (exportCache.has(file)) return exportCache.get(file)
	if (seen.has(file)) return new Set()
	seen.add(file)
	const src = readFileSync(file, 'utf8')
	const names = new Set()
	for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) {
		names.add(m[1])
	}
	for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
		for (const part of m[1].split(',')) {
			const token = part.trim()
			if (token === '') continue
			const asMatch = token.match(/\bas\s+([A-Za-z_$][\w$]*)$/)
			names.add(asMatch ? asMatch[1] : token)
		}
	}
	if (/export\s+default\b/.test(src)) names.add('default')
	for (const m of src.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) {
		const target = resolveSpec(file, m[1])
		if (target) for (const name of exportedNames(target, seen)) names.add(name)
	}
	exportCache.set(file, names)
	return names
}

/** Named bindings a module imports from local specifiers. */
function namedImports(src) {
	const bindings = []
	for (const m of src.matchAll(/(?:^|\n)\s*import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
		for (const part of m[1].split(',')) {
			const token = part.trim()
			if (token === '') continue
			const imported = token.split(/\s+as\s+/)[0].trim()
			bindings.push({ name: imported, spec: m[2] })
		}
	}
	for (const m of src.matchAll(/(?:^|\n)\s*export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
		for (const part of m[1].split(',')) {
			const token = part.trim()
			if (token === '') continue
			const imported = token.split(/\s+as\s+/)[0].trim()
			bindings.push({ name: imported, spec: m[2] })
		}
	}
	return bindings.filter((binding) => binding.spec.startsWith('.'))
}

const failures = []
let checked = 0
for (const file of files) {
	const src = readFileSync(file, 'utf8')
	for (const binding of namedImports(src)) {
		const target = resolveSpec(file, binding.spec)
		if (target === null) {
			failures.push(`${relative(process.cwd(), file).split(sep).join('/')}: cannot resolve '${binding.spec}'`)
			continue
		}
		checked++
		if (!exportedNames(target).has(binding.name)) {
			failures.push(
				`${relative(process.cwd(), file).split(sep).join('/')}: '${binding.name}' is not exported by `
				+ `${relative(process.cwd(), target).split(sep).join('/')}`,
			)
		}
	}
}

assert.deepEqual(failures, [], 'unresolved named imports:\n  ' + failures.join('\n  '))
console.log(`OK import bindings: ${checked} named imports across ${files.length} modules all resolve`)
