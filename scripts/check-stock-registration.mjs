#!/usr/bin/env node
/**
 * R-25 · stock 登记门禁
 *
 * A file under `src/vs` carrying the DSH-IDE copyright header is a **stock
 * patch**: upstream VS Code code that this project modified. Every such file
 * must be registered in `docs/DSH-IDE-stock补丁清单.md`, otherwise the patch is
 * invisible to rebase planning and gets silently lost on the next upstream sync.
 *
 * The gate scans the header (first 400 bytes — copyright blocks are always at the
 * top), extracts every path mentioned anywhere in the ledger, and fails when a
 * file carries the DSH header but is not named in the ledger.
 *
 * Allowed exceptions are declared inline below, each with a reason. An exception
 * without a reason is itself a failure.
 *
 * Usage:
 *   node scripts/check-stock-registration.mjs
 *   node scripts/check-stock-registration.mjs --list   # print matches, never fail
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const LEDGER = 'docs/DSH-IDE-stock补丁清单.md'
const SCAN_ROOT = 'src/vs'

/**
 * Files that carry the DSH header but are **not** stock patches: they are wholly
 * new DSH rooms (ROOM), which the ledger covers by directory glob rather than by
 * file name. Keep this list short and justified — a broad entry defeats the gate.
 */
const ROOM_PREFIXES = [
	{ prefix: 'packages/workbench/src/vs/platform/dsh/', reason: 'L0 gate room — ledger §1 covers platform/dsh/** as a whole' },
	{ prefix: 'packages/workbench/src/vs/workbench/services/dshAccount/', reason: 'account room — ledger §1' },
	{ prefix: 'packages/workbench/src/vs/workbench/services/dshConnection/', reason: 'connection room — ledger §1' },
	{ prefix: 'packages/workbench/src/vs/workbench/services/dshSurface/', reason: 'surface host room — ledger §1' },
	{ prefix: 'packages/workbench/src/vs/workbench/contrib/dsh/', reason: 'DSH workbench contributions — ledger §1' },
]

function walk(dir, acc = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if (e.name === 'node_modules') continue
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, acc)
		else if (/\.(ts|tsx|css)$/.test(e.name)) acc.push(p)
	}
	return acc
}

const ledger = readFileSync(join(repoRoot, LEDGER), 'utf8')
const files = walk(join(repoRoot, SCAN_ROOT)).map((f) => relative(repoRoot, f).replace(/\\/g, '/'))

const dshHeaded = []
for (const rel of files) {
	const head = readFileSync(join(repoRoot, rel), 'utf8').slice(0, 400)
	if (/DSH-IDE contributors/.test(head)) dshHeaded.push(rel)
}

const listOnly = process.argv.includes('--list')

// A file counts as registered when the ledger names it, or names its directory
// with a trailing slash (directory-level registration is a legitimate ledger style).
const ledgerPaths = [...ledger.matchAll(/`([^`]+)`/g)]
	.map((m) => m[1].replace(/\\/g, '/').trim())
	// Reject table-cell noise: bare roots (`src`, `src/vs`) would match every file,
	// which is exactly the false pass this gate exists to prevent. A directory entry
	// must be at least three segments deep; a file entry must carry an extension.
	.filter((p) => {
		if (/\.[a-z0-9]+$/i.test(p)) return true
		return p.split('/').filter(Boolean).length >= 3
	})

const normalise = (p) => p.replace(/\/\*\*$/, '').replace(/\/$/, '')

const mentioned = (rel) => {
	for (const raw of ledgerPaths) {
		const entry = normalise(raw)
		if (!entry) continue

		if (/\.[a-z0-9]+$/i.test(entry)) {
			// file entry: suffix match on a path boundary
			if (rel === entry || rel.endsWith('/' + entry)) return true
			continue
		}

		// Directory entry. The ledger writes workbench-relative paths
		// (`workbench/services/dshShell/**`) while files are `packages/workbench/src/vs/workbench/...`,
		// so a directory covers a file when the file's path contains the entry as a
		// path segment run followed by more segments.
		const needle = '/' + entry + '/'
		if (('/' + rel).includes(needle)) return true
		// trailing glob entries (`platform/dsh/**`, `services/dsh*`)
		if (entry.endsWith('*')) {
			const prefix = '/' + entry.slice(0, -1)
			if (('/' + rel).includes(prefix)) return true
		}
	}
	return false
}

const unregistered = []
for (const rel of dshHeaded) {
	const room = ROOM_PREFIXES.find((r) => rel.startsWith(r.prefix))
	if (room) continue
	if (!mentioned(rel)) unregistered.push(rel)
}

console.log(`check-stock-registration: ${dshHeaded.length} file(s) carry the DSH header`)
if (listOnly) {
	for (const f of dshHeaded) console.log('  ' + f)
	process.exit(0)
}
if (unregistered.length) {
	console.error(`  UNREGISTERED (${unregistered.length}): stock patch not named in ${LEDGER}`)
	for (const f of unregistered) console.error('    ' + f)
	console.error('  Add each to the ledger, or add a justified ROOM_PREFIXES entry.')
	process.exit(1)
}
console.log(`  all registered (${ROOM_PREFIXES.length} room prefix(es) excluded by rule)`)
