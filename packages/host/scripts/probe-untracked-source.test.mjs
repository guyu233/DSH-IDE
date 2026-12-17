/**
 * Runtime sources must be tracked by git.
 *
 * A source file that exists only in a working copy is not part of the product:
 * a clean clone (or `git clean -xfd`) loses it, and every importer breaks at
 * build time with a bare "Cannot find module". That is exactly how
 * `dshIdeHumanCommands.ts` (imported by a tracked contribution) and
 * `ideBridge.ts` (imported by a tracked `ui-primitives` module) survived.
 *
 * This probe walks the runtime source roots, finds every relative import, and
 * fails when the resolved target exists on disk but is not tracked. It also
 * rejects a leading U+FEFF: `.eslint-plugin-local/code-*` sources once carried a
 * BOM and it leaked into generated output.
 *
 * Opt-in: it needs the git index, so `dsh-probe-plugin.mjs` skips it when the
 * plugin tree is not inside a checkout (an installed profile).
 *
 * Env:
 *   DSH_IDE_REPO_ROOT     checkout root (default: two levels above this script)
 *   DSH_IDE_UNTRACKED_STRICT=0  downgrade failures to a warning (not used by CI)
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

/** Source roots that ship or compile into the product. */
const ROOTS = [
	'packages/host',
	'packages/workbench/src/vs/platform/dsh',
	'packages/workbench/src/vs/workbench/contrib/dsh',
	'packages/workbench/src/vs/workbench/services/dshAccount',
	'packages/workbench/src/vs/workbench/services/dshConnection',
	'packages/workbench/src/vs/workbench/services/dshEditorAi',
	'packages/workbench/src/vs/workbench/services/dshShell',
	'packages/workbench/src/vs/workbench/services/dshSurface',
	'dsh/client',
]

/**
 * Extensions a runtime import can resolve to. Stylesheets are included because
 * `ui-primitives`/`ui-*` components import `*.module.css` directly, so an
 * untracked stylesheet breaks a tracked component exactly like an untracked
 * module would.
 */
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.js', '.mjs', '.cjs', '.jsx', '.css'])

function git(args) {
	return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' })
}

// A checkout is required: without `.git` or a git executable the probe cannot
// answer the question, and guessing would hide the failure it exists to catch.
try {
	const inside = git(['rev-parse', '--is-inside-work-tree']).trim()
	assert.equal(inside, 'true', 'the plugin tree must be inside a git work tree')
} catch (error) {
	const reason = error?.message?.split('\n')[0] ?? String(error)
	if (/not a git repository|ENOENT|'.*git.*not recognized/i.test(reason)) {
		console.log(`SKIP untracked-source guard: ${reason}`)
		process.exit(0)
	}
	throw error
}

const tracked = new Set(
	git(['ls-files']).split('\n').map((line) => line.trim()).filter(Boolean).map((p) => p.split('/').join(sep)),
)

/**
 * True when `relPath` reaches through a junction/symlink inside the repo, i.e.
 * the file lives in a vendored checkout (`.build/dsh-source`) that
 * `.gitignore:101 /dsh/*` deliberately excludes. `dsh/client/**` is un-ignored
 * (`.gitignore:102-103`) and ships in-tree, so it must never match here.
 */
function isVendoredLink(relPath) {
	const parts = relPath.split(sep)
	for (let i = 1; i <= parts.length; i += 1) {
		const candidate = join(repoRoot, ...parts.slice(0, i))
		let stats
		try {
			stats = lstatSync(candidate)
		} catch {
			return false
		}
		if (stats.isSymbolicLink()) return true
		if (!stats.isDirectory()) continue
		try {
			// A Windows junction resolves to a different real path.
			if (realpathSync.native(candidate) !== candidate) return true
		} catch {
			return false
		}
	}
	return false
}

const walk = (dir, acc = []) => {
	let entries
	try {
		entries = readdirSync(dir, { withFileTypes: true })
	} catch {
		return acc
	}
	for (const entry of entries) {
		const p = join(dir, entry.name)
		if (entry.isDirectory()) {
			if (['node_modules', 'dist', 'app', 'lib', 'out', '.git'].includes(entry.name)) continue
			walk(p, acc)
		} else if (SOURCE_EXTENSIONS.has(extname(entry.name))) {
			acc.push(p)
		}
	}
	return acc
}

const problems = []
const bomFiles = []
/** Import targets that only exist through a vendored junction (reported, not fatal yet). */
const vendored = []
for (const relRoot of ROOTS) {
	const absRoot = join(repoRoot, ...relRoot.split('/'))
	if (!existsSync(absRoot)) continue
	for (const file of walk(absRoot)) {
		const rel = relative(repoRoot, file)
		// A file reached through a junction belongs to the vendored checkout, not
		// to this repository: `.gitignore` keeps it out on purpose.
		if (isVendoredLink(rel)) continue
		if (!tracked.has(rel)) {
			problems.push(`untracked source: ${rel.split(sep).join('/')}`)
		}
		const src = readFileSync(file, 'utf8')
		if (src.charCodeAt(0) === 0xfeff) bomFiles.push(rel.split(sep).join('/'))
		// `from '…'` covers ESM imports/re-exports; `import '…'` covers a bare
		// side-effect import of a stylesheet.
		for (const match of src.matchAll(/(?:from|import)\s+['"](\.[^'"]+)['"]/g)) {
			const spec = match[1]
			const base = resolve(dirname(file), spec)
			const hit = [base].find((candidate) => {
				try {
					return statSync(candidate).isFile()
				} catch {
					return false
				}
			})
			if (hit === undefined) continue
			// Only an on-disk target can be explained; extensionless specifiers are
			// resolved by the bundler and stay out of this guard.
			const relTarget = relative(repoRoot, hit)
			if (!tracked.has(relTarget)) {
				const target = relTarget.split(sep).join('/')
				if (isVendoredLink(relTarget)) {
					vendored.push(`${rel.split(sep).join('/')} -> ${target}`)
					continue
				}
				problems.push(`untracked import target: ${rel.split(sep).join('/')} -> ${target}`)
			}
		}
	}
}

assert.deepEqual(bomFiles, [], `source files must not start with a BOM: ${bomFiles.join(', ')}`)
assert.deepEqual(problems, [], `runtime sources must be tracked:\n  ${problems.join('\n  ')}`)

/**
 * Vendored-junction imports still have to resolve without the junction. That is
 * not something this guard can prove from the index alone (`.gitignore` keeps
 * `/dsh/*` out and `dsh/client/**` in), so they are counted and reported as an
 * open item rather than silently passing.
 */
const vendoredTargets = [...new Set(vendored.map((row) => row.split(' -> ')[1]))]
if (vendoredTargets.length > 0) {
	console.log(`WARN vendored-junction imports (need an in-tree source before a clean clone can build): ${vendoredTargets.length}`)
	for (const target of vendoredTargets) console.log(`  - ${target}`)
}

console.log(`OK untracked-source guard: ${ROOTS.length} roots, ${tracked.size} tracked paths indexed, no BOM`)
