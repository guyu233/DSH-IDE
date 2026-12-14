#!/usr/bin/env node
/**
 * Gate 1 (owner ruling, 2026-12-14): **error-set differential**, not "tsc is green".
 *
 * `tsc -p src/tsconfig.json` cannot be green here — `electron` / `original-fs`
 * types are not installed and are deliberately not going to be (installing them
 * mid-deletion makes regressions unattributable; a shim would fake green).
 *
 * So the question becomes "did MY deletion introduce a NEW error?", which is a
 * set difference:
 *   1. snapshot the error set before the edit   -> .build/s3-tsc-before.txt
 *   2. snapshot after each deletion batch       -> .build/s3-tsc-after.txt
 *   3. NEW errors must be exactly 0
 *
 * Error identity is `file(line,col): code: message` with the repo root stripped,
 * because absolute temp paths shift between runs.
 *
 * Usage:
 *   node scripts/tsc-error-set.mjs --snapshot .build/s3-tsc-before.txt
 *   node scripts/tsc-error-set.mjs --diff .build/s3-tsc-before.txt
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function arg(name, fallback) {
	const i = process.argv.indexOf(name)
	return i >= 0 ? process.argv[i + 1] : fallback
}
const snapshotTo = arg('--snapshot', '')
const diffAgainst = arg('--diff', '')

const tscArgs = ['--project', './src/tsconfig.json', '--noEmit', '--skipLibCheck', '--pretty', 'false']

/**
 * Resolve the compiler. This repo pins TypeScript 6 through the
 * `@typescript/typescript6` alias, so there is no `node_modules/typescript/bin/tsc`;
 * the `.bin` shims are the supported entry point. If neither exists we abort —
 * reporting "0 errors" because the compiler never ran would be a fake gate.
 */
const tscShim = process.platform === 'win32'
	? join(repoRoot, 'node_modules', '.bin', 'tsc.cmd')
	: join(repoRoot, 'node_modules', '.bin', 'tsc')
if (!existsSync(tscShim)) {
	console.error(`tsc-error-set: no TypeScript executable at ${tscShim} — cannot judge the error set`)
	process.exit(2)
}

let output = ''
let launched = false
try {
	const result = execFileSync(tscShim, tscArgs, {
		cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 128 * 1024 * 1024,
		shell: process.platform === 'win32',
	})
	output = String(result ?? '')
	launched = true
} catch (error) {
	// tsc exits non-zero when it reports errors; that is the expected path.
	output = `${error.stdout ?? ''}\n${error.stderr ?? ''}`
	launched = error.status === 1 || error.status === 2
}
if (!launched && !/error TS\d+/.test(output)) {
	console.error('tsc-error-set: compiler produced neither diagnostics nor a recognisable exit — refusing to report an error set')
	console.error(output.slice(0, 800))
	process.exit(2)
}

const counts = new Map()
for (const line of output.split(/\r?\n/)) {
	const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line.trim())
	if (!m) continue
	const rel = relative(repoRoot, m[1]).replace(/\\/g, '/')
	// Identity excludes line/column: an edit that adds or removes a line shifts
	// every later diagnostic in that file, which would make a correct batch look
	// like wholesale churn. Multiplicity is kept so a file gaining a SECOND
	// identical diagnostic still registers as a change.
	const key = `${rel}: ${m[4]}: ${m[5]}`
	counts.set(key, (counts.get(key) ?? 0) + 1)
}
const errors = new Set()
for (const [key, count] of counts) errors.add(count > 1 ? `${key} [x${count}]` : key)
const sorted = [...errors].sort()

if (snapshotTo) {
	writeFileSync(join(repoRoot, snapshotTo), sorted.join('\n') + '\n', 'utf8')
	console.log(`tsc-error-set: snapshot ${sorted.length} error(s) -> ${snapshotTo}`)
	process.exit(0)
}

if (!diffAgainst) {
	console.error('usage: node scripts/tsc-error-set.mjs --snapshot <file> | --diff <file>')
	process.exit(1)
}
const beforePath = join(repoRoot, diffAgainst)
if (!existsSync(beforePath)) {
	console.error(`tsc-error-set: missing baseline ${diffAgainst}`)
	process.exit(1)
}
const before = new Set(readFileSync(beforePath, 'utf8').split(/\r?\n/).filter(Boolean))
const added = sorted.filter((e) => !before.has(e))
const removed = [...before].filter((e) => !errors.has(e))

console.log(`tsc-error-set: before ${before.size}, after ${sorted.length}, removed ${removed.length}, NEW ${added.length}`)
if (removed.length) {
	console.log(`  removed (expected: deleting files removes their errors):`)
	for (const r of removed.slice(0, 12)) console.log('    - ' + r)
	if (removed.length > 12) console.log(`    … +${removed.length - 12} more`)
}
if (added.length) {
	console.error(`  NEW ERRORS (must be 0 — this batch introduced breakage):`)
	for (const a of added.slice(0, 30)) console.error('    + ' + a)
	process.exit(1)
}
console.log('  no new errors')
