#!/usr/bin/env node
/**
 * R-27 · probe grouping
 *
 * Groups the offline probes so failures are diagnosable and a future CI can run
 * cheap structural checks before the ones that need a built shell.
 *
 * Groups:
 *   host-offline  runs with no repo build; reads packages/host sources + fixtures
 *   ide-build     needs out/ or dsh/client/<pkg>/lib to exist
 *   joint-live    needs a running IDE or CDP endpoint (skipped when absent)
 *   boundary      contract / ledger / import-graph assertions over src/vs
 *
 * Classification reads each probe's own imports and spawn calls, so a new probe
 * lands in the right group without a hand-maintained list.
 *
 * Usage:
 *   node scripts/probe-groups.mjs
 *   node scripts/probe-groups.mjs --json
 *   node scripts/probe-groups.mjs --check
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const dirs = [
	join(repoRoot, 'packages', 'host', 'scripts'),
	join(repoRoot, 'packages', 'workbench', 'test', 'dsh-probes'),
	join(repoRoot, 'scripts'),
]

function probes() {
	const out = []
	for (const dir of dirs) {
		let entries
		try { entries = readdirSync(dir) } catch { continue }
		for (const e of entries) {
			if (!/^probe-.*\.test\.mjs$/.test(e) && !/^probe-.*\.mjs$/.test(e)) continue
			out.push(join(dir, e))
		}
	}
	return out
}

function classify(file) {
	const src = readFileSync(file, 'utf8')

	if (/CDP|cdp|9222|connectOverCDP|playwright/i.test(src)) return 'joint-live'
	if (/src\/vs|known-issues|client-overlays|lib-manifest|stock/.test(src)) return 'boundary'
	if (/(^|[\\/])out[\\/]|dsh\/client\/.*\/lib|packages\/host\/app/.test(src)) return 'ide-build'
	return 'host-offline'
}

const files = probes().sort()
const groups = { 'host-offline': [], 'ide-build': [], 'joint-live': [], boundary: [] }
for (const f of files) {
	groups[classify(f)].push(relative(repoRoot, f).split('\\').join('/'))
}

const total = Object.values(groups).reduce((a, b) => a + b.length, 0)

if (process.argv.includes('--json')) {
	console.log(JSON.stringify({ total, groups }, null, 2))
	process.exit(0)
}

for (const name of Object.keys(groups)) {
	const list = groups[name]
	console.log(name + ' (' + list.length + ')')
	for (const f of list) console.log('  ' + f)
}
console.log('')
console.log('total ' + total + ' probe file(s)')

if (process.argv.includes('--check')) {
	const empty = Object.keys(groups).filter((n) => groups[n].length === 0)
	if (empty.length) {
		console.error('probe-groups: empty group(s): ' + empty.join(', '))
		process.exit(1)
	}
	console.log('probe-groups: OK all four groups populated')
}
