/**
 * Apply-time module closure must not contain install-only borrow machinery.
 *
 * src/adapters/runtime/borrow/materialize.ts states "Install-time materialize only (γ).
 * Runtime start must not call this." — but a barrel import pulled it into the
 * static closure of index.js, so every plugin apply parsed it. This probe pins
 * the load-time boundary, not just the call-time one.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const entry = join(root, 'src/index.ts')

const resolveSpec = (from, spec) => {
	if (!spec.startsWith('.')) return null
	const p = resolve(dirname(from), spec)
	return existsSync(p) ? p : null
}

function staticSpecs(src) {
	const specs = []
	// import/export ... from 'spec' — the clause may span newlines.
	for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s+[\s\S]*?\sfrom\s*['"]([^'"]+)['"]/g)) {
		specs.push(m[1])
	}
	// side-effect import 'spec'
	for (const m of src.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)) {
		specs.push(m[1])
	}
	return specs
}

const seen = new Set()
const stack = [entry]
while (stack.length > 0) {
	const file = stack.pop()
	if (seen.has(file)) continue
	seen.add(file)
	for (const spec of staticSpecs(readFileSync(file, 'utf8'))) {
		const target = resolveSpec(file, spec)
		if (target) stack.push(target)
	}
}

const closure = new Set([...seen].map((f) => relative(root, f).split(sep).join('/')))

const INSTALL_ONLY = [
	'src/adapters/runtime/borrow/materialize.ts',
	'src/adapters/runtime/borrow/catalog.ts',
	'src/adapters/runtime/borrow/electron.ts',
	'src/adapters/runtime/borrow/shims.ts',
	'src/adapters/runtime/borrow/system-path.ts',
]
const APPLY_NEEDED = [
	'src/adapters/runtime/borrow/paths.ts',
	'src/adapters/runtime/borrow/discover.ts',
	'src/adapters/runtime/borrow/fs.ts',
]

for (const mod of INSTALL_ONLY) {
	assert.ok(
		!closure.has(mod),
		`install-only module must stay out of the apply-time closure: ${mod}`,
	)
}
for (const mod of APPLY_NEEDED) {
	assert.ok(
		closure.has(mod),
		`apply-time module must stay in the closure: ${mod}`,
	)
}

assert.equal(
	existsSync(join(root, 'launch/borrow/index.mjs')),
	false,
	'borrow barrel index.mjs must stay deleted (leaf imports only)',
)

console.log(`OK apply-time closure: ${closure.size} modules, no install-only borrow machinery`)

