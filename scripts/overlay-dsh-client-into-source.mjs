/**
 * Copy editable dsh/client/<pkg> sources into `.build/dsh-source/packages/client/<pkg>`
 * (excluding generated lib/), so the DSH tsdown graph builds our tree.
 *
 * R-17: no IDE-only shell package remains; every client package (including
 * ui-layout) is overlaid one-to-one and built from the same graph.
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(__dirname, '..')
const srcRoot = join(repoRoot, 'dsh', 'client')
const destRoot = join(repoRoot, '.build', 'dsh-source', 'packages', 'client')

const SKIP_DIRS = new Set(['node_modules', '.git'])
const SKIP_NAMES = new Set(['lib-manifest.json', 'CLOSURE.md', 'LIB_SOURCE.md', 'SOURCE.md', 'README.md'])

if (!existsSync(destRoot)) {
	console.error('missing DSH source client tree; run scripts/ensure-dsh-source.mjs first')
	process.exit(1)
}

const overlaid = []
for (const ent of readdirSync(srcRoot, { withFileTypes: true })) {
	if (!ent.isDirectory() || SKIP_DIRS.has(ent.name)) {
		continue
	}
	const from = join(srcRoot, ent.name)
	const to = join(destRoot, ent.name)
	if (!existsSync(join(from, 'package.json'))) {
		continue
	}
	if (existsSync(to)) {
		rmSync(to, { recursive: true, force: true })
	}
	mkdirSync(dirname(to), { recursive: true })
	cpSync(from, to, {
		recursive: true,
		filter: (p) => {
			const base = p.split(/[/\\]/).pop()
			if (base === 'lib' || base === 'node_modules') {
				return false
			}
			if (SKIP_NAMES.has(base ?? '')) {
				return false
			}
			try {
				return !statSync(p).isSymbolicLink()
			} catch {
				return true
			}
		},
	})
	overlaid.push(ent.name)
	console.log(`overlay ${ent.name}`)
}

const preset = join(srcRoot, 'tsdown.client.ts')
if (existsSync(preset)) {
	cpSync(preset, join(destRoot, 'tsdown.client.ts'))
	console.log('overlay tsdown.client.ts')
}

writeFileSync(join(destRoot, '.dsh-ide-overlay.json'), `${JSON.stringify({
	overlaid: overlaid.sort(),
	from: 'dsh/client',
	at: new Date().toISOString(),
}, null, '\t')}\n`)
console.log(`overlaid ${overlaid.length} packages → ${destRoot}`)
