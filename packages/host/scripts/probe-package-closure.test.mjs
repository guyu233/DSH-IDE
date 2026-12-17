/**
 * Every module the plugin can load must be shipped by package.json files[].
 *
 * The tarball is built from files[] globs. A module reached by a static import
 * OR by a dynamic import (tools.js, borrow/materialize.mjs, install-prepare.mjs)
 * that no glob covers would work in the checkout and fail inside the installed
 * bundle. This probe walks the real import graph from index.js and asserts
 * coverage.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const entry = join(root, 'dist', 'index.js')

const resolveSpec = (from, spec) => {
	if (!spec.startsWith('.')) return null
	const p = resolve(dirname(from), spec)
	return existsSync(p) ? p : null
}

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
	return specs.filter((spec) => spec.startsWith('.'))
}

const seen = new Set()
const stack = [entry]
while (stack.length > 0) {
	const file = stack.pop()
	if (seen.has(file)) continue
	seen.add(file)
	for (const spec of localSpecs(readFileSync(file, 'utf8'))) {
		const target = resolveSpec(file, spec)
		if (target) stack.push(target)
	}
}

const modules = [...seen].map((f) => relative(root, f).split(sep).join("/"))

function globToRegExp(glob) {
	const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
	return new RegExp('^' + escaped + '$')
}

const files = pkg.files ?? []
function covered(modulePath) {
	return files.some((glob) => {
		if (glob.endsWith('/**')) return modulePath.startsWith(glob.slice(0, -2))
		if (glob.includes('*')) return globToRegExp(glob).test(modulePath)
		return glob === modulePath
	})
}

const uncovered = modules.filter((m) => !covered(m))
	assert.deepEqual(uncovered, [], 'modules not shipped by package.json files[]: ' + uncovered.join(', '))

// Contract files must stay explicitly listed (npm always packs package.json).
for (const required of ['cordis.patch.yml', 'icon.svg']) {
	assert.ok(files.includes(required), 'files[] must keep ' + required)
}

console.log('OK package closure: ' + modules.length + ' loadable modules all covered by files[]')
