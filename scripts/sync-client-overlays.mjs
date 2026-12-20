/**
 * Sync `dsh/ide-overlays/client/**` from the live `dsh/client` tree for exactly
 * the rows the registry lists. The registry is the manifest (derived from the
 * baseline); the overlay directory is its materialised copy. Keeping them in
 * one script is what makes `materialize --check` meaningful: without it a
 * registry regenerated after a source edit points at bytes that do not exist.
 *
 * Usage:
 *   node scripts/sync-client-overlays.mjs          # copy live -> overlay
 *   node scripts/sync-client-overlays.mjs --check  # fail when out of sync
 */
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const liveRoot = join(repoRoot, 'dsh', 'client')
const overlayRoot = join(repoRoot, 'dsh', 'ide-overlays', 'client')
const registryPath = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const check = process.argv.includes('--check')

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const registry = JSON.parse(readFileSync(registryPath, 'utf8'))

const problems = []
let copied = 0
const wanted = new Set()

for (const [pkg, { files }] of Object.entries(registry.packages)) {
	for (const [rel, row] of Object.entries(files)) {
		const live = join(liveRoot, pkg, rel)
		const dest = join(overlayRoot, pkg, rel)
		if (row.class === 'delete') {
			// A deletion has no overlay bytes; the live tree must not carry the file.
			if (existsSync(live)) problems.push(`deleted file still present in live source: ${pkg}/${rel}`)
			if (existsSync(dest)) problems.push(`stale overlay copy for deleted file: ${pkg}/${rel}`)
			continue
		}
		wanted.add(`${pkg}/${rel}`)
		if (!existsSync(live)) { problems.push(`missing live file: ${pkg}/${rel}`); continue }
		const liveSha = sha256(live)
		if (liveSha !== row.overlaySha256) {
			problems.push(`live file does not match registry overlaySha256: ${pkg}/${rel}`)
			continue
		}
		if (existsSync(dest) && sha256(dest) === row.overlaySha256) continue
		if (check) { problems.push(`overlay copy out of sync: ${pkg}/${rel}`); continue }
		mkdirSync(dirname(dest), { recursive: true })
		cpSync(live, dest)
		copied++
	}
}

// Any overlay file the registry no longer lists is dead weight; drop it.
function walk(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name)
		if (entry.isDirectory()) walk(p, acc, base)
		else if (entry.isFile()) acc.push(relative(base, p).split(/[\\/]/).join('/'))
	}
	return acc
}
const stale = walk(overlayRoot).filter((rel) => !wanted.has(rel))
if (stale.length) {
	if (check) problems.push(...stale.map((rel) => `stale overlay file: ${rel}`))
	else {
		for (const rel of stale) { rmSync(join(overlayRoot, rel), { force: true }); copied++ }
	}
}

if (problems.length) {
	console.error(`sync-client-overlays: ${problems.length} problem(s)`)
	for (const p of problems.slice(0, 20)) console.error('  ' + p)
	process.exit(1)
}
console.log(`sync-client-overlays: OK ${wanted.size} file(s)${check ? '' : `, ${copied} updated`}`)
