#!/usr/bin/env node
/**
 * Regenerate the `$PkgNames` array in `scripts/sync-dsh-client.ps1` from
 * `dsh/client/lib-manifest.json`.
 *
 * Why: the array was hand-maintained and had drifted to 54 entries while the
 * tree held 81 (52 real + 29 junctions) and the manifest tracked 52 syncable
 * packages. `--check` fails when they disagree, so drift is caught in CI rather
 * than discovered during a re-sync.
 *
 * Usage:
 *   node scripts/gen-sync-package-list.mjs          # rewrite the array
 *   node scripts/gen-sync-package-list.mjs --check  # exit 1 on drift
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const scriptPath = join(repoRoot, 'scripts', 'sync-dsh-client.ps1')
const manifestPath = join(repoRoot, 'dsh', 'client', 'lib-manifest.json')

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const pkgNames = Object.keys(manifest.sources ?? {}).sort()
if (pkgNames.length === 0) {
	console.error('gen-sync-package-list: lib-manifest.json has no `sources`')
	process.exit(1)
}

const text = readFileSync(scriptPath, 'utf8')
const NL = text.includes('\r\n') ? '\r\n' : '\n'
const start = text.indexOf('$PkgNames = @(')
if (start < 0) {
	console.error('gen-sync-package-list: $PkgNames anchor missing in sync-dsh-client.ps1')
	process.exit(1)
}
let depth = 0
let end = -1
for (let k = text.indexOf('(', start); k < text.length; k++) {
	if (text[k] === '(') depth++
	else if (text[k] === ')') { depth--; if (depth === 0) { end = k; break } }
}
if (end < 0) {
	console.error('gen-sync-package-list: unbalanced $PkgNames array')
	process.exit(1)
}

const block = [
	'$PkgNames = @(',
	...pkgNames.map((n, i) => `\t'${n}'${i === pkgNames.length - 1 ? '' : ','}`),
	')',
].join(NL)

const next = text.slice(0, start) + block + text.slice(end + 1)

if (process.argv.includes('--check')) {
	const norm = (s) => s.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
if (norm(next) !== norm(text)) {
		console.error(`gen-sync-package-list: drift — sync-dsh-client.ps1 does not match the ${pkgNames.length} packages in lib-manifest.json`)
		process.exit(1)
	}
	console.log(`gen-sync-package-list: OK ${pkgNames.length} package(s) in sync`)
	process.exit(0)
}

writeFileSync(scriptPath, (text.startsWith('\uFEFF') ? '\uFEFF' : '') + next.replace(/^\uFEFF/, ''), 'utf8')
console.log(`gen-sync-package-list: wrote ${pkgNames.length} package(s)`)
