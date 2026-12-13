/**
 * Build-time only: materialize a writable **DSH source tree** under
 * `.build/dsh-source` so `build-dsh-client.mjs` can run Typert/tsc/tsdown.
 *
 * DSH-IDE has **no product harness**. Runtime backend is DSH (EditorPeer → Host).
 * This cache lives under `.build/` (gitignored), never under `dsh/`.
 *
 * Pin = `dsh/client/SOURCE.md` commit.
 *
 * Usage:
 *   node scripts/ensure-dsh-source.mjs [--force]
 *   DSH_SOURCE=<DSH checkout> node scripts/ensure-dsh-source.mjs [--force]
 *
 * `DSH_HARNESS_LOCAL` is accepted as a deprecated alias for `DSH_SOURCE`.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(__dirname, '..')
const sourceDir = join(repoRoot, '.build', 'dsh-source')
const force = process.argv.includes('--force')
const localRoot = process.env.DSH_SOURCE
	? resolve(process.env.DSH_SOURCE)
	: (process.env.DSH_HARNESS_LOCAL ? resolve(process.env.DSH_HARNESS_LOCAL) : '')

const PINNED = (() => {
	const source = join(repoRoot, 'dsh', 'client', 'SOURCE.md')
	if (!existsSync(source)) {
		return 'da0d9842537f4ce472691d53ad9467eaa5a0b0a8'
	}
	const m = /Commit:\s*([0-9a-f]{7,40})/i.exec(readFileSync(source, 'utf8'))
	return m?.[1] ?? 'da0d9842537f4ce472691d53ad9467eaa5a0b0a8'
})()

const SPARSE_PATHS = [
	'packages',
	'vendor',
	'scripts',
	'patches',
	'apps',
	'benchmarks',
	'native/system',
]

const ROOT_FILES = [
	'package.json',
	'pnpm-workspace.yaml',
	'pnpm-lock.yaml',
	'tsconfig.json',
	'tsconfig.base.json',
	'tsconfig.base.client.json',
	'tsconfig.client.json',
	'tsconfig.host.json',
	'tsdown.config.ts',
	'.npmrc',
]

function run(cmd, args, opts = {}) {
	const r = spawnSync(cmd, args, {
		cwd: opts.cwd ?? repoRoot,
		stdio: 'inherit',
		shell: false,
		env: process.env,
	})
	if (r.status !== 0) {
		throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`)
	}
}

function runCapture(cmd, args, cwd) {
	const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: false })
	if (r.status !== 0) {
		throw new Error(`${cmd} ${args.join(' ')} failed: ${r.stderr || r.stdout}`)
	}
	return (r.stdout || '').trim()
}

function writeStamp(head, source) {
	writeFileSync(join(sourceDir, '.dsh-source-stamp.json'), `${JSON.stringify({
		commit: PINNED,
		head,
		sparse: SPARSE_PATHS,
		source,
		updatedAt: new Date().toISOString(),
	}, null, '\t')}\n`)
}

function materializeFromLocal(root) {
	if (!existsSync(join(root, 'packages')) || !existsSync(join(root, 'package.json'))) {
		throw new Error(`DSH_SOURCE is not a DSH checkout: ${root}`)
	}
	let head = PINNED
	if (existsSync(join(root, '.git'))) {
		head = runCapture('git', ['rev-parse', 'HEAD'], root)
	}
	console.log(`materializing DSH source from ${root} (${head.slice(0, 12)}) → ${sourceDir}`)
	mkdirSync(dirname(sourceDir), { recursive: true })
	if (existsSync(sourceDir)) {
		rmSync(sourceDir, { recursive: true, force: true })
	}
	mkdirSync(sourceDir, { recursive: true })

	for (const path of SPARSE_PATHS) {
		const from = join(root, path)
		if (!existsSync(from)) {
			console.warn(`skip missing sparse path: ${path}`)
			continue
		}
		console.log(`copy ${path}`)
		cpSync(from, join(sourceDir, path), {
			recursive: true,
			filter: (src) => {
				const base = src.split(/[/\\]/).pop() ?? ''
				return !['node_modules', '.turbo', 'dist', 'out', 'coverage', '.git'].includes(base)
			},
		})
	}
	for (const file of ROOT_FILES) {
		const from = join(root, file)
		if (existsSync(from)) {
			cpSync(from, join(sourceDir, file))
		} else {
			console.warn(`skip missing root file: ${file}`)
		}
	}
	writeStamp(head, `local:${root}`)
	console.log(`DSH source ready ${head.slice(0, 12)} (local)`)
}

if (force && existsSync(sourceDir)) {
	console.log('removing existing .build/dsh-source (--force)')
	rmSync(sourceDir, { recursive: true, force: true })
}

const stampPath = join(sourceDir, '.dsh-source-stamp.json')

/**
 * A checkout is only a repository when its git directory still carries HEAD.
 * Measured 2026-12-13: `.build/dsh-source/.git` had been reduced to
 * objects/refs/packed-refs/shallow, so `git -C` silently walked up to the
 * DSH-IDE repository and every `fetch`/`checkout` below would have run against
 * the wrong remote. Treat that state as "no repository" instead of trusting it.
 */
const hasRepo = existsSync(join(sourceDir, '.git', 'HEAD'))

if (localRoot) {
	if (!force && existsSync(stampPath) && existsSync(join(sourceDir, 'package.json'))) {
		const stamp = JSON.parse(readFileSync(stampPath, 'utf8'))
		if (stamp.commit === PINNED && String(stamp.source ?? '').startsWith('local:')) {
			console.log(`DSH source ok at ${String(stamp.head).slice(0, 12)} (${sourceDir})`)
			process.exit(0)
		}
	}
	materializeFromLocal(localRoot)
	process.exit(0)
}

if (hasRepo && existsSync(stampPath)) {
	const stamp = JSON.parse(readFileSync(stampPath, 'utf8'))
	const head = runCapture('git', ['rev-parse', 'HEAD'], sourceDir)
	if (stamp.commit === PINNED && head.startsWith(PINNED.slice(0, 7))) {
		console.log(`DSH source ok at ${head.slice(0, 12)} (${sourceDir})`)
		process.exit(0)
	}
}

if (
	existsSync(stampPath)
	&& existsSync(join(sourceDir, 'package.json'))
	&& existsSync(join(sourceDir, 'packages', 'client'))
) {
	const stamp = JSON.parse(readFileSync(stampPath, 'utf8'))
	if (stamp.commit === PINNED || String(stamp.head ?? '').startsWith(PINNED.slice(0, 7))) {
		console.log(`DSH source ok at ${String(stamp.head ?? stamp.commit).slice(0, 12)} (${sourceDir})`)
		process.exit(0)
	}
}

mkdirSync(dirname(sourceDir), { recursive: true })
if (!hasRepo) {
	if (existsSync(sourceDir) && existsSync(join(sourceDir, 'package.json'))) {
		throw new Error(
			`.build/dsh-source exists without a usable .git (missing HEAD) and stamp does not match ${PINNED.slice(0, 12)}. `
			+ `Re-run with --force, or set DSH_SOURCE to a full DSH checkout.`,
		)
	}
	console.log(`cloning sparse DSH source → ${sourceDir}`)
	mkdirSync(sourceDir, { recursive: true })
	run('git', ['clone', '--filter=blob:none', '--sparse', '--no-checkout',
		'https://github.com/deepseek-ai/deepseek-harness.git', sourceDir])
}

console.log(`checking out ${PINNED}`)
run('git', ['-C', sourceDir, 'fetch', '--depth', '1', 'origin', PINNED])
run('git', ['-C', sourceDir, 'sparse-checkout', 'init', '--cone'])
run('git', ['-C', sourceDir, 'sparse-checkout', 'set', ...SPARSE_PATHS])
run('git', ['-C', sourceDir, 'checkout', '--force', PINNED])

for (const file of ROOT_FILES) {
	const r = spawnSync('git', ['-C', sourceDir, 'checkout', PINNED, '--', file], {
		cwd: repoRoot,
		stdio: 'inherit',
		shell: false,
	})
	if (r.status !== 0) {
		console.warn(`skip missing root file: ${file}`)
	}
}

const head = runCapture('git', ['rev-parse', 'HEAD'], sourceDir)
writeStamp(head, 'git')
console.log(`DSH source ready ${head.slice(0, 12)}`)
