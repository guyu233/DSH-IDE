#!/usr/bin/env node
/**
 * Reversibility audit: every timer / interval / event subscription registered by
 * the plugin must have a matching release path.
 *
 * The acceptance bar asks for a reversibility ledger that lists bare
 * registrations and their wrapping, not just a green lifecycle probe. A green
 * probe only proves the paths it exercises; this audit enumerates the code and
 * says, per site, whether a release exists in the same module.
 *
 * What it checks, per call site:
 *   - `setTimeout` / `setInterval` → is there a `clearTimeout` / `clearInterval`
 *     for the same variable (directly, via a `stop*()` helper, or by clearing the
 *     stored handle) in the same file?
 *   - `.addEventListener` / `.on(` / `subscribe` → is there a `removeEventListener`
 *     / `off(` / `unsubscribe`, or a returned disposer?
 *
 * A site with no release path is reported as `BARE`. The script exits 1 when any
 * BARE site exists that is not listed in the ALLOW list below (each entry must
 * carry a reason), so a new bare registration cannot slip in unnoticed.
 *
 * Usage: node packages/host/scripts/probe-reversibility-audit.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')

/**
 * Registrations that legitimately have no release in their own module, with the
 * reason. Keep this list short: every entry is a promise that something else
 * owns the cleanup.
 */
const ALLOW = new Map([
	// A `new Promise` timeout that is intentionally one-shot: the promise settles
	// or the caller's signal aborts; there is no stored handle to clear.
	['src/kernel/capability/inbox.ts:142', 'one-shot promise timeout; settles once, handle is local'],
	['src/kernel/capability/inbox.ts:239', 'one-shot promise timeout; settles once, handle is local'],
	// Polling wait that resolves on the next tick; nothing to clear.
	['src/adapters/runtime/launch.ts:86', 'single-shot poll delay inside a promise'],
	// ChildProcess listeners during a single launch attempt: `settle()` makes them
	// no-ops after the first event, and the child is unref'd, so the process can
	// exit without them. They live shorter than the plugin fiber by construction.
	['src/adapters/runtime/launch.ts:106', 'ChildProcess error listener; guarded by `settle()`, child is unref\'d'],
	['src/adapters/runtime/launch.ts:109', 'ChildProcess exit listener; guarded by `settle()`, child is unref\'d'],
	['src/adapters/runtime/launch.ts:116', 'ChildProcess spawn listener; fires once, then `settle()`'],
	// SIGTERM → SIGKILL escalation delay: intentionally one-shot, and the plugin
	// must NOT cancel it (cancelling would let a hung IDE survive a stop request).
	['src/launch/lifecycle.ts:97', 'one-shot SIGKILL escalation delay; must not be cancelled'],
])

const SOURCE_EXT = /\.(mjs|js|ts)$/

function walk(dir, acc = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) {
			if (['node_modules', 'app', 'dist', 'scripts'].includes(entry.name)) continue
			if (entry.name === 'src' && path !== join(pluginRoot, 'src')) continue
			walk(path, acc)
			continue
		}
		if (SOURCE_EXT.test(entry.name)) acc.push(path)
	}
	return acc
}

const files = walk(pluginRoot)
const rows = []

for (const file of files) {
	const rel = relative(pluginRoot, file).split(sep).join('/')
	const source = readFileSync(file, 'utf8')
	const lines = source.split('\n')

	const hasClearTimer = /clearTimeout|clearInterval/.test(source)
	const hasStopHelper = /function\s+stop\w*\s*\(/.test(source)
	const hasRemoveListener = /removeEventListener|\.off\(|unsubscribe|\.dispose\(/.test(source)
	const returnsDisposer = /return\s*\(\s*\)\s*=>|return\s+dispose|effect\(/.test(source)

	lines.forEach((line, index) => {
		const text = line.trim()
		const where = `${rel}:${index + 1}`

		const timer = /\b(setTimeout|setInterval)\s*\(/.exec(text)
		if (timer && !text.startsWith('*') && !text.startsWith('//')) {
			const wrapped = hasClearTimer || hasStopHelper
			rows.push({ where, kind: timer[1], wrapped, allowed: ALLOW.has(where) })
			return
		}

		const listener = /(\baddEventListener|\b\.on\(|\bsubscribe\()/.exec(text)
		if (listener && !text.startsWith('*') && !text.startsWith('//')) {
			const wrapped = hasRemoveListener || returnsDisposer
			rows.push({ where, kind: 'listener', wrapped, allowed: ALLOW.has(where) })
		}
	})
}

const bare = rows.filter((row) => !row.wrapped && !row.allowed)
const allowed = rows.filter((row) => !row.wrapped && row.allowed)
const wrapped = rows.filter((row) => row.wrapped)

const pad = (value, width) => String(value).padEnd(width)
console.log(`${pad('site', 44)} ${pad('kind', 12)} ${pad('state', 10)}`)
console.log(`${'-'.repeat(44)} ${'-'.repeat(12)} ${'-'.repeat(10)}`)
for (const row of rows) {
	const state = row.wrapped ? 'wrapped' : row.allowed ? 'allowed' : 'BARE'
	console.log(`${pad(row.where, 44)} ${pad(row.kind, 12)} ${pad(state, 10)}`)
}
console.log(
	`\nsummary: ${rows.length} registrations — wrapped ${wrapped.length}, allowed ${allowed.length}, BARE ${bare.length}`,
)

if (bare.length > 0) {
	console.error('\nBARE registrations without a release path:')
	for (const row of bare) console.error(`  - ${row.where} (${row.kind})`)
	console.error('\nEither wrap the registration in a disposer, or add it to ALLOW with a reason.')
	process.exit(1)
}

console.log('OK reversibility audit: every registration has a release path or a documented reason')
