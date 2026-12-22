#!/usr/bin/env node
/**
 * Process-boundary rule check (refactor plan R-08 / architecture §2.2 boundary 1).
 *
 * R-08 asks for native `no-restricted-imports`. This probe covers the same three
 * rules statically over the *relative* import graph, which is what the plugin and
 * the engine actually use to reach each other (a bare specifier cannot express
 * "the sibling directory" for a `private` package that is not in the workspace).
 *
 * Rules, all three must hold:
 *
 *   1. `src/**`            must not import `packages/host/**`
 *   2. `packages/host/**`  must not import `src/**`
 *   3. `packages/host/**`  must not import `packages/workbench/**`
 *
 * `packages/workbench` and `src/` are the SAME side (architecture §3.2 P1: the engine
 * stays at the root while `packages/workbench` is a thin shell), so ide → src and
 * src → ide are both allowed.
 *
 * Only relative specifiers are resolved: a bare specifier (`node:fs`,
 * `@deepseek-ai/*`) leaves the repository or is a declared dependency, and both
 * are out of scope here.
 *
 * Usage: node packages/host/scripts/probe-process-boundary.test.mjs
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..', '..')

const HOST = join(repoRoot, 'packages', 'host')
const IDE = join(repoRoot, 'packages', 'workbench')
const SRC = join(repoRoot, 'packages', 'workbench', 'src')

const SOURCE_EXT = /\.(mjs|cjs|js|ts|tsx|mts|cts)$/
const SKIP_DIRS = new Set(['node_modules', 'dist', 'out', 'app', '.git'])

function walk(dir, acc = []) {
	if (!existsSync(dir)) return acc
	let entries
	try { entries = readdirSync(dir, { withFileTypes: true }) } catch (error) { if (error?.code === 'ENOENT') return acc; throw error }
	for (const entry of entries) {
		// probe-boundary-lint writes these transient, deliberately broken fixtures for the
		// duration of its own run and removes them in its finally block. A parallel walk can
		// see a fixture that just vanished; it is not part of the tree under test.
		if (entry.name.startsWith('__boundaryLintCounterexample')) continue
		if (entry.isDirectory()) {
			if (SKIP_DIRS.has(entry.name)) continue
			walk(join(dir, entry.name), acc)
		} else if (SOURCE_EXT.test(entry.name)) {
			acc.push(join(dir, entry.name))
		}
	}
	return acc
}

/** Relative specifiers only; bare ones are out of scope by design. */
function relativeSpecifiers(file) {
	let src
	try { src = readFileSync(file, 'utf8') } catch (error) { if (error?.code === 'ENOENT') return []; throw error }
	const specs = new Set()
	for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s+[\s\S]{0,400}?\sfrom\s*['"]([^'"]+)['"]/g)) {
		if (m[1].startsWith('.')) specs.add(m[1])
	}
	for (const m of src.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)) {
		if (m[1].startsWith('.')) specs.add(m[1])
	}
	// Dynamic import('…') with a literal argument.
	for (const m of src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
		if (m[1].startsWith('.')) specs.add(m[1])
	}
	return [...specs]
}

/** Resolve a relative specifier to a real file, trying the usual extensions. */
function resolveSpecifier(fromFile, spec) {
	const base = resolve(dirname(fromFile), spec)
	const candidates = [base]
	for (const ext of ['.mjs', '.cjs', '.js', '.ts', '.tsx', '.json']) candidates.push(base + ext)
	for (const index of ['index.mjs', 'index.js', 'index.ts', 'index.tsx']) candidates.push(join(base, index))
	for (const candidate of candidates) {
		if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
	}
	return null
}

const isUnder = (file, root) => {
	const rel = relative(root, file)
	return rel !== '' && !rel.startsWith('..') && !rel.startsWith(sep)
}

const violations = []

function check(label, files, forbiddenRoots) {
	for (const file of files) {
		for (const spec of relativeSpecifiers(file)) {
			const target = resolveSpecifier(file, spec)
			if (target === null) continue
			for (const [rootName, root] of forbiddenRoots) {
				if (isUnder(target, root)) {
					violations.push(
						`${label}: ${relative(repoRoot, file).split(sep).join('/')} -> ` +
							`${spec} (resolves into ${rootName})`,
					)
				}
			}
		}
	}
}

// 1. engine must not reach into the Host plugin
check('src -> packages/host', walk(SRC), [['packages/host', HOST]])
// 2. Host plugin must not reach into the engine
check('packages/host -> src', walk(HOST), [['src', SRC]])
// 3. Host plugin must not reach into the IDE module
check('packages/host -> packages/workbench', walk(HOST), [['packages/workbench', IDE]])
// (ide -> src and ide -> nothing else are allowed: same side, architecture §3.2)

const scanned = {
	src: walk(SRC).length,
	host: walk(HOST).length,
	ide: walk(IDE).length,
}

assert.deepEqual(
	violations,
	[],
	`process-boundary violations:\n  ${violations.join('\n  ')}`,
)

console.log(
	`OK process boundary: src ${scanned.src} files, packages/host ${scanned.host}, packages/workbench ${scanned.ide}; ` +
		'no src<->host and no host->ide relative imports',
)
