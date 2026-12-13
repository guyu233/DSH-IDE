/**
 * Materialize the **pristine** DSH client sources the overlay baseline is
 * measured against (plan R-13/R-14, architecture §9.5).
 *
 * Why this exists: `.build/dsh-source` cannot answer "did we fork this file?".
 * `overlay-dsh-client-into-source.mjs` replaces every `packages/client/<pkg>`
 * with a copy of `dsh/client/<pkg>` before each build, so a diff against it
 * reports "edited since the last build", not "edited vs upstream". Measured
 * 2026-12-13: that mix-up turned 13 packages / 45 files of real divergence into
 * a reported 5 packages / 11 files.
 *
 * The clone is sparse (`packages/client` only) and blob-filtered: it carries
 * sources, not history, and never lands in git.
 *
 * Usage:
 *   node scripts/fetch-dsh-upstream.mjs
 *   node scripts/fetch-dsh-upstream.mjs --force
 */
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(repoRoot, '.build', 'dsh-upstream')
const force = process.argv.includes('--force')
const REPO = 'https://github.com/deepseek-ai/deepseek-harness.git'

function fail(message) {
	console.error(`fetch-dsh-upstream: ${message}`)
	process.exit(1)
}

function git(args, cwd = repoRoot) {
	const result = spawnSync('git', args, { cwd, stdio: 'inherit' })
	if (result.status !== 0) fail(`git ${args.join(' ')} failed (${result.status})`)
}

/** The pinned upstream identity recorded by the in-tree client copy. */
function readPin() {
	const sourceMd = join(repoRoot, 'dsh', 'client', 'SOURCE.md')
	if (!existsSync(sourceMd)) fail('dsh/client/SOURCE.md is missing — cannot read the pinned commit')
	const text = readFileSync(sourceMd, 'utf8')
	const commit = /-\s*Commit:\s*([0-9a-f]{40})/i.exec(text)?.[1]
	const tag = /-\s*Tag:\s*(\S+)/i.exec(text)?.[1] ?? null
	if (!commit) fail('dsh/client/SOURCE.md records no 40-char commit')
	return { commit, tag }
}

const { commit, tag } = readPin()

if (force && existsSync(target)) {
	console.log(`removing ${relative(repoRoot, target)} (--force)`)
	rmSync(target, { recursive: true, force: true })
}

if (!existsSync(join(target, '.git'))) {
	console.log(`cloning pristine ${tag ?? commit.slice(0, 12)} → ${relative(repoRoot, target)}`)
	git(['clone', '--filter=blob:none', '--no-checkout', '--sparse', REPO, target])
}

const head = spawnSync('git', ['-C', target, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
const current = head.status === 0 ? head.stdout.trim() : ''
if (current !== commit) {
	console.log(`checking out ${commit}`)
	git(['-C', target, 'fetch', '--depth', '1', 'origin', commit])
	git(['-C', target, 'sparse-checkout', 'init', '--cone'])
	git(['-C', target, 'sparse-checkout', 'set', 'packages/client'])
	git(['-C', target, 'checkout', '--force', commit])
}

const packages = join(target, 'packages', 'client')
if (!existsSync(packages) || !statSync(packages).isDirectory()) fail(`no packages/client under ${target}`)
const count = spawnSync('git', ['-C', target, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim()
console.log(`pristine upstream ready: ${count.slice(0, 12)} (${tag ?? 'no tag'}) → ${relative(repoRoot, packages)}`)
