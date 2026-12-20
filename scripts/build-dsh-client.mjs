/**
 * Build dsh/client ModuleLoader libs via the **DSH source graph** (build cache):
 *   ensure `.build/dsh-source` (or DSH_SOURCE) → overlay → pnpm install
 *   → Typert → host tsc → host tsdown → desktop bundle
 *   → client tsc → client tsdown → copy lib/
 *
 * DSH-IDE has no product harness — this cache is compile-only; runtime is Door→DSH.
 *
 * Usage:
 *   node scripts/build-dsh-client.mjs
 *   node scripts/build-dsh-client.mjs --skip-install
 *   node scripts/build-dsh-client.mjs --only ui-chat,ui-dockkit
 *   DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { detectDshClientChanges, verifyOverlayRegistry } from './dsh-client-delta.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(__dirname, '..')
const dshSourceDir = join(repoRoot, '.build', 'dsh-source')
const clientDest = join(repoRoot, 'dsh', 'client')
/**
 * R-14 commit A has no overlay registry: the client tree is pristine upstream.
 * The build must still work there (A is "buildable, not shippable"), so the
 * marker verifier is skipped and no overlay is applied to the source cache.
 */
const overlayRegistryPath = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const upstreamTreeMode = process.argv.includes('--upstream-only') || !existsSync(overlayRegistryPath)
/**
 * Targeted rebuild: `--only a,b` rebuilds those packages' `lib/` from the same
 * overlay + tsc + tsdown pipeline without paying for the host face, the desktop
 * bundle. Editing one file used to mean a full-workspace build
 * or a hand patch of the shipped JS — and the hand patches are exactly how
 * `lib/` fell behind `src/` (ui-primitives' IDE-DEF-33 ack never shipped).
 */
const onlyArg = (() => {
	const inline = process.argv.find((arg) => arg.startsWith('--only='))
	if (inline) return inline.slice('--only='.length)
	const index = process.argv.indexOf('--only')
	return index >= 0 ? process.argv[index + 1] ?? '' : ''
})()
const only = onlyArg
	? [...new Set(onlyArg.split(',').map((name) => name.trim()).filter(Boolean))]
	: null
if (only !== null && only.length === 0) {
	console.error('build-dsh-client: --only needs a comma-separated package list')
	process.exit(1)
}
for (const name of only ?? []) {
	if (!existsSync(join(clientDest, name, 'package.json'))) {
		console.error(`build-dsh-client: --only names no client package: ${name}`)
		process.exit(1)
	}
}
const skipInstall = process.argv.includes('--skip-install') || only !== null

/** Official client defines for IDE brand gate (Desktop parity). */
function officialClientEnv() {
	const sourceMd = join(clientDest, 'SOURCE.md')
	const text = existsSync(sourceMd) ? readFileSync(sourceMd, 'utf8') : ''
	const commit = (text.match(/Commit:\s*([0-9a-f]{7,40})/i) || [])[1] || 'unknown'
	const tag = (text.match(/Tag:\s*dsh-v([^\s]+)/i) || [])[1]
	const accountPkg = join(clientDest, 'ui-settings-account', 'package.json')
	const version = tag
		|| (existsSync(accountPkg) ? JSON.parse(readFileSync(accountPkg, 'utf8')).version : undefined)
		|| '0.0.0-dsh-ide'
	return {
		DSH_BUILD_CLIENT_PROFILE: 'official',
		DSH_CLIENT_BUILD_PROFILE: 'official',
		DSH_CLIENT_TITLE: 'DeepSeek Harness',
		DSH_CLIENT_COMMIT_HASH: commit,
		DSH_CLIENT_VERSION: version,
		DSH_CLIENT_GIT_DIRTY: '',
	}
}

function run(cmd, args, cwd, env = {}) {
	console.log(`\n== $ ${cmd} ${args.join(' ')}`)
	const r = spawnSync(cmd, args, {
		cwd,
		stdio: 'inherit',
		shell: process.platform === 'win32' && /\.cmd$/i.test(cmd),
		env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=8192', ...env },
	})
	if (r.status !== 0) {
		process.exit(r.status ?? 1)
	}
}

function runNode(script, args = []) {
	run(process.execPath, [join(__dirname, script), ...args], repoRoot)
}

function pnpm(args, env = {}) {
	const cmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
	run(cmd, args, dshSourceDir, env)
}

runNode('ensure-dsh-source.mjs')

// Single truth for the hybrid split: live src vs sealed baseline. If the
// registry is stale, a modified package could be marked `host` and silently
// borrow the Host's unmodified bundle — fail before building anything.
const clientChanges = detectDshClientChanges({ repoRoot })
let forkedPackages = new Set()
if (!upstreamTreeMode) {
	const drift = [...clientChanges.problems, ...verifyOverlayRegistry(clientChanges, { repoRoot })]
	if (drift.length > 0) {
		console.error(`build-dsh-client: client change detection failed (${drift.length} problem(s)):`)
		for (const problem of drift.slice(0, 20)) console.error(`  ${problem}`)
		console.error('run: node scripts/gen-client-overlays.mjs && node scripts/sync-client-overlays.mjs')
		process.exit(1)
	}
	forkedPackages = new Set(clientChanges.forkedPackages)
}
// Source markers only — ModuleLoader libs are verified after copy (stale libs would false-fail).
if (upstreamTreeMode) {
	console.log('== upstream-only client tree: skip IDE overlay markers (commit A is pristine by definition)')
} else {
	run(process.execPath, [join(__dirname, 'verify-client-overlays.mjs'), '--source-only'], repoRoot)
}
runNode('overlay-dsh-client-into-source.mjs')

for (const file of ['client-build-environment.ts', 'experimental-package-policy.ts', 'bundle-input-isolation.ts']) {
	const from = join(__dirname, file)
	const to = join(dshSourceDir, 'scripts', file)
	if (existsSync(from)) {
		cpSync(from, to)
	}
}

if (!skipInstall) {
	const corepack = spawnSync('corepack', ['--version'], { encoding: 'utf8' })
	if (corepack.status === 0) {
		run('corepack', ['prepare', 'pnpm@11.28.5', '--activate'], dshSourceDir)
	}
	pnpm(['install', '--frozen-lockfile'])
}

run(process.execPath, ['--import', 'tsx/esm', join(dshSourceDir, 'scripts', 'generate-typert.ts')], dshSourceDir)
// The host compiler emits `lib/types/index.js` for the Node half of every
// package, which the client pass bundles as `lib/index.js` — a targeted rebuild
// needs it too, so only the host *bundles* are skipped.
pnpm(['exec', 'tsx', 'scripts/compile-referenced-projects.ts', 'host'])
if (only === null) {
	pnpm(['exec', 'tsdown', '--config-loader', 'native', '--env.DSH_BUILD_FACE', 'host'])
	pnpm(['--filter', '@deepseek-ai/dsh-desktop', 'run', 'bundle'])
}
pnpm(['exec', 'tsx', 'scripts/compile-referenced-projects.ts', 'client'])
{
	const clientEnv = officialClientEnv()
	console.log(`client tsdown env profile=${clientEnv.DSH_CLIENT_BUILD_PROFILE} version=${clientEnv.DSH_CLIENT_VERSION} commit=${clientEnv.DSH_CLIENT_COMMIT_HASH}`)
	// tsdown matches `--filter` against the config's cwd exactly, compared as a
	// path relative to the process cwd — so the platform separator must be preserved.
	const filter = (only ?? []).flatMap((name) => [
		'-F',
		relative(dshSourceDir, join(dshSourceDir, 'packages', 'client', name)),
	])
	pnpm(['exec', 'tsdown', '--config-loader', 'native', '--env.DSH_BUILD_FACE', 'client', ...filter], clientEnv)
}

const sourceClient = join(dshSourceDir, 'packages', 'client')
const copied = []
const missing = []
/** src-tree digest per package that produced a lib in this run. */
const builtSrc = {}

function hasClientLib(libDir) {
	return existsSync(join(libDir, 'client.js'))
		|| existsSync(join(libDir, 'client.browser.js'))
		|| existsSync(join(libDir, 'index.js'))
}

for (const ent of readdirSync(clientDest, { withFileTypes: true })) {
	if (!ent.isDirectory()) {
		continue
	}
	if (only !== null && !only.includes(ent.name)) {
		continue
	}
	if (!existsSync(join(clientDest, ent.name, 'package.json'))) {
		continue
	}
	const fromLib = join(sourceClient, ent.name, 'lib')
	const toLib = join(clientDest, ent.name, 'lib')
	if (!existsSync(fromLib) || !hasClientLib(fromLib)) {
		missing.push(ent.name)
		continue
	}
	if (existsSync(toLib)) {
		rmSync(toLib, { recursive: true, force: true })
	}
	mkdirSync(dirname(toLib), { recursive: true })
	cpSync(fromLib, toLib, { recursive: true })
	stripSourceMaps(toLib)
	copied.push(ent.name)
	builtSrc[ent.name] = srcTreeHash(join(clientDest, ent.name, 'src'))
	const entry = ['client.js', 'client.browser.js', 'index.js']
		.map(n => join(toLib, n))
		.find(existsSync)
	const kb = entry ? (statSync(entry).size / 1024).toFixed(1) : '?'
	console.log(`copy lib ${ent.name} (${kb}KB)`)
}

/** Drop *.map from shipped client libs (maps stay in build cache). */
function stripSourceMaps(dir) {
	const stack = [dir]
	while (stack.length) {
		const cur = stack.pop()
		for (const name of readdirSync(cur)) {
			const p = join(cur, name)
			const st = statSync(p)
			if (st.isDirectory()) {
				stack.push(p)
			} else if (name.endsWith('.map')) {
				rmSync(p, { force: true })
			}
		}
	}
}

/**
 * Digest one package's `src` tree: paths plus bytes, so "did the shipped lib
 * come from the sources on disk now?" is answerable without a rebuild.
 */
function srcTreeHash(dir) {
	const hash = createHash('sha256')
	for (const rel of walkFiles(dir).sort()) {
		hash.update(rel).update('\0').update(readFileSync(join(dir, rel))).update('\0')
	}
	return hash.digest('hex')
}

function walkFiles(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) walkFiles(path, acc, base)
		else if (entry.isFile()) acc.push(relative(base, path).split(sep).join('/'))
	}
	return acc
}

/**
 * Record which `src` tree each `lib/` was built from. `verify-client-overlays`
 * and the hand patchers used to edit shipped JS directly; without this stamp
 * nothing can tell a fresh lib from one that predates the last src edit.
 */
const stampPath = join(clientDest, 'lib-stamp.json')
const libStamp = existsSync(stampPath) ? JSON.parse(readFileSync(stampPath, 'utf8')) : {}
libStamp.$comment = 'src-tree digest each lib/ was built from. Do not hand-edit: written by scripts/build-dsh-client.mjs.'
libStamp.method = 'scripts/build-dsh-client.mjs'
libStamp.packages = { ...(libStamp.packages ?? {}) }
for (const [name, digest] of Object.entries(builtSrc)) {
	libStamp.packages[name] = { srcHash: digest, at: new Date().toISOString() }
}
writeFileSync(stampPath, `${JSON.stringify(libStamp, null, '\t')}\n`)

if (only === null) {
}
// Re-verify IDE markers + official defines after lib copy (no rewrite).
runNode('verify-client-overlays.mjs', upstreamTreeMode ? ['--upstream'] : [])

if (only !== null) {
	console.log(`\ntargeted rebuild done: ${copied.join(', ')}`)
	console.log('lib-manifest.json / LIB_SOURCE.md left untouched (they describe a full build)')
	process.exit(missing.length > 0 ? 1 : 0)
}

/**
 * Source split (R-19, architecture §9.6): a package whose `src` is byte-equal to
 * the sealed upstream baseline is a **clean** package — the Host already serves
 * that same UI, so IDE need not carry a copy. A package listed in the overlay
 * registry is a **fork** and must be built and shipped.
 *
 * `packages` stays the in-tree boot list (unchanged shape, unchanged readers).
 * `sources` carries the full map so the stager can prove what it skipped.
 */
const sourceOf = (name) => (forkedPackages.has(name) ? 'in-tree' : 'host')
const allBuilt = [...copied].sort()
const unbuiltForked = [...forkedPackages].filter((name) => !allBuilt.includes(name))
if (unbuiltForked.length > 0) {
	console.error(`build-dsh-client: forked package(s) did not produce a lib/: ${unbuiltForked.join(', ')}`)
	process.exit(1)
}
const inTreePackages = allBuilt.filter((name) => sourceOf(name) === 'in-tree')
const hostPackages = allBuilt.filter((name) => sourceOf(name) === 'host')
const packages = inTreePackages
const sources = Object.fromEntries(allBuilt.map((name) => [name, sourceOf(name)]))
const clientEnvForManifest = officialClientEnv()
const stamp = {
	generatedAt: new Date().toISOString(),
	method: 'scripts/build-dsh-client.mjs',
	pipeline: [
		'generate-typert',
		'compile-referenced-projects host',
		'tsdown DSH_BUILD_FACE=host',
		'desktop bundle',
		'compile-referenced-projects client',
		'tsdown DSH_BUILD_FACE=client (official profile)',

		'verify-client-overlays (no byte patches)',
	],
	dshSource: dshSourceDir,
	note: 'Build cache only (.build/dsh-source). Runtime backend is DSH via EditorPeer.',
	baseline: {
		dshTag: clientChanges.identity.dshTag ?? clientChanges.baseline.dshTag,
		dshCommit: clientChanges.identity.dshCommit ?? clientChanges.baseline.dshCommit,
		dshVersion: clientEnvForManifest.DSH_CLIENT_VERSION,
	},
	packages,
	sources,
	hostPackages,
	missing: missing.sort(),
}
writeFileSync(join(clientDest, 'lib-manifest.json'), `${JSON.stringify(stamp, null, '\t')}\n`)
writeFileSync(join(clientDest, 'LIB_SOURCE.md'), `# Built \`lib/\` provenance

- Method: \`scripts/build-dsh-client.mjs\`
- DSH source cache: \`.build/dsh-source\` (or \`DSH_SOURCE\`) @ commit in \`SOURCE.md\`
- **Not a product harness.** Runtime is EditorPeer → DSH.
- Pipeline: Typert → host \`tsc\` → host \`tsdown\` → desktop bundle → client \`tsc\` → client \`tsdown\` → copy \`lib/\`
- \`ui-layout\`: built from its own src (R-16); it is the only \`root\` registrar
- Generated: ${stamp.generatedAt}
- Packages: ${packages.length}
${missing.length ? `- Missing lib: ${missing.join(', ')}\n` : ''}
Editable source: \`dsh/client/*/src\`. Rebuild:

\`\`\`bash
DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs
node scripts/build-dsh-client.mjs --skip-install
\`\`\`
`)

if (missing.length) {
	console.error(`missing lib for: ${missing.join(', ')}`)
	process.exit(1)
}
console.log(`\ndone: ${packages.length} packages`)
