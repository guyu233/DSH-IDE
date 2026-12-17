/**
 * Generate the plugin-side EditorPeer path table from its single truth.
 *
 * Refactor plan R-09 (S1): `packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts` is the one
 * source; `packages/host/src/adapters/dsh-channel/paths.ts` is a **generated** artifact. Before this
 * script existed both tables were hand-written and `dshProtocol.ts:39` admitted the
 * mirror in a comment, so the two could drift with nothing catching it.
 *
 * The generator is intentionally tiny and dependency-free: it reads the protocol
 * table with a strict regex, refuses anything it cannot parse (a silent skip would
 * recreate the drift it exists to remove), and writes a file whose header says it
 * is generated.
 *
 * Usage:
 *   node scripts/gen-peer-paths.mjs          # write peer/paths.mjs
 *   node scripts/gen-peer-paths.mjs --check  # exit 1 if the file is stale
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const SOURCE = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', 'dshProtocol.ts')
const TARGET = join(repoRoot, 'packages/host', 'src', 'adapters', 'dsh-channel', 'paths.ts')
const checkOnly = process.argv.includes('--check')

const source = readFileSync(SOURCE, 'utf8')

const rootMatch = source.match(/export const DSH_SESSION_ROOT = '([^']+)';/)
if (!rootMatch) fail('dshProtocol.ts must export DSH_SESSION_ROOT as a string literal')
const sessionRoot = rootMatch[1]

/** Entries of `export const DSH_SESSION = { key: `${DSH_SESSION_ROOT}/seg` }`. */
function parseSessionTable(text) {
	const start = text.indexOf('export const DSH_SESSION = {')
	if (start < 0) fail('dshProtocol.ts must export DSH_SESSION')
	const end = text.indexOf('} as const;', start)
	if (end < 0) fail('DSH_SESSION must be declared `as const`')
	const body = text.slice(start, end)
	const entries = []
	// A `/** … */` doc comment immediately above an entry is carried over, so the
	// generated file keeps the same explanation the source carries.
	//
	// Single-line `/** x */` and multi-line blocks both end on the same line they
	// close on; treating a line that CONTAINS `*/` as "still inside the comment"
	// swallowed the entry right after it (dropped 5 of 10 paths, caught by the
	// diff before it reached the tree).
	let pending = null
	let inBlock = false
	for (const line of body.split('\n').slice(1)) {
		const trimmed = line.trim()
		if (inBlock) {
			if (trimmed.includes('*/')) inBlock = false
			continue
		}
		if (trimmed.startsWith('/**')) {
			pending = trimmed
			if (!trimmed.includes('*/')) inBlock = true
			continue
		}
		const match = trimmed.match(/^(\w+):\s*`\$\{DSH_SESSION_ROOT\}([^`]*)`,?$/)
		if (match) {
			entries.push({ key: match[1], segment: match[2], doc: pending })
			pending = null
			continue
		}
		if (trimmed !== '') pending = null
	}
	return entries
}

const entries = parseSessionTable(source)
if (entries.length === 0) fail('DSH_SESSION must contain at least one `key: `${DSH_SESSION_ROOT}/…`` entry')

const lines = [
	'/**',
	' * EditorPeer control URL table (single source of truth for Host + IDE `DSH_SESSION`).',
	' * Credentials never travel in query strings — only Authorization.',
	' *',
	' * Data plane paths (`/api`, `/assets`, mux) are Host-native; Origin forwards them directly.',
	' *',
	` * GENERATED FILE — do not edit by hand.`,
	` * Source: src/vs/platform/dsh/common/dshProtocol.ts (DSH_SESSION_ROOT / DSH_SESSION)`,
	` * Regenerate: node scripts/gen-peer-paths.mjs   (drift check: --check)`,
	' */',
	`export const SESSION_ROOT = '${sessionRoot}'`,
	'',
	'export const SESSION_PATHS = Object.freeze({',
]
for (const entry of entries) {
	if (entry.doc !== null) lines.push(`\t${entry.doc}`)
	lines.push(`\t${entry.key}: \`\${SESSION_ROOT}${entry.segment}\`,`)
}
lines.push(
	'})',
	'',
	'export function isSessionPath(path) {',
	'\tfor (const sessionPath of Object.values(SESSION_PATHS)) {',
	'\t\tif (path === sessionPath || path.startsWith(`${sessionPath}/`)) return true',
	'\t}',
	'\treturn false',
	'}',
	'',
)
const generated = lines.join('\n')

const current = readFileSync(TARGET, 'utf8')
if (checkOnly) {
	if (current !== generated) {
		console.error('peer/paths.mjs is STALE — run: node scripts/gen-peer-paths.mjs')
		process.exit(1)
	}
	console.log(`OK peer/paths.mjs up to date (${entries.length} paths, root '${sessionRoot}')`)
	process.exit(0)
}

if (current !== generated) {
	writeFileSync(TARGET, generated, 'utf8')
	console.log(`wrote peer/paths.mjs (${entries.length} paths, root '${sessionRoot}')`)
} else {
	console.log(`peer/paths.mjs already current (${entries.length} paths)`)
}

function fail(message) {
	console.error(`gen-peer-paths: ${message}`)
	process.exit(2)
}
