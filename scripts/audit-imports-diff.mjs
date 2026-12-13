#!/usr/bin/env node
/**
 * Differential import audit: compare the current dangling-import set against a
 * baseline snapshot, so a structural deletion is judged on **new** breakage only.
 *
 * This machine cannot run `typecheck-client` (no `electron` types → ~349
 * pre-existing errors), so "did my deletion leave a dangling relative import?"
 * is the only decidable compile-level question. It must be asked differentially:
 * 7 dangling imports pre-date this work (test fixtures and upstream tests), and a
 * deletion that adds none is structurally sound.
 *
 * Usage:
 *   node scripts/audit-imports.mjs 2> .build/imports-before.txt     # snapshot
 *   node scripts/audit-imports-diff.mjs .build/imports-before.list   # after
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const baselinePath = process.argv[2]
if (!baselinePath) {
	console.error('usage: node scripts/audit-imports-diff.mjs <baseline.list>')
	process.exit(1)
}
const baseline = new Set(
	readFileSync(baselinePath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
)

let stderr = ''
try {
	execFileSync(process.execPath, [new URL('./audit-imports.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], {
		encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
	})
	console.log(`audit-imports-diff: no dangling imports at all (baseline had ${baseline.size})`)
	process.exit(0)
} catch (error) {
	stderr = String(error.stderr ?? '')
}

const current = new Set(
	stderr.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('src/')),
)
const added = [...current].filter((x) => !baseline.has(x))
const fixed = [...baseline].filter((x) => !current.has(x))

console.log(`audit-imports-diff: baseline ${baseline.size}, current ${current.size}`)
if (fixed.length) {
	console.log(`  fixed (${fixed.length}):`)
	for (const f of fixed) console.log('    - ' + f)
}
if (added.length) {
	console.error(`  NEW DANGLING (${added.length}):`)
	for (const a of added) console.error('    + ' + a)
	process.exit(1)
}
console.log('  no new dangling imports')
