#!/usr/bin/env node
/**
 * fetch-vscode-upstream.mjs — materialize the read-only VS Code upstream cache that
 * `dsh-upstream-materialize.mjs` / `dsh-upstream-verify.mjs` / `dsh-upstream-sync.mjs` read.
 *
 * Why this exists (plan 35 Phase 5 CI): `packages/workbench` is a generated tree and is
 * gitignored, so a clean checkout has no workbench at all. The product gate (`dsh:quality`)
 * and `dsh-upstream-verify` therefore need the pristine upstream cache first:
 *   `.build/vscode-upstream/<tag>/` (tag from `dsh/upstream.lock.json` workbench.tag).
 *
 * The cache is a sparse, blob-filtered checkout of microsoft/vscode at the lock tag:
 * only `src`, `build`, `extensions`, `resources`, `test` plus the repo-root files that
 * the workbench build reads (package.json, product.json, pnpm-workspace.yaml, …).
 * It carries sources, not history, and never lands in git.
 *
 * Usage:
 *   node scripts/fetch-vscode-upstream.mjs [--force] [--tag <tag>]
 */
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'https://github.com/microsoft/vscode.git'
const force = process.argv.includes('--force')
const tagArg = process.argv.includes('--tag') ? process.argv[process.argv.indexOf('--tag') + 1] : null

function fail(message) {
	console.error(`fetch-vscode-upstream: ${message}`)
	process.exit(1)
}
function git(args, cwd = repoRoot) {
	const result = spawnSync('git', args, { cwd, stdio: 'inherit' })
	if (result.status !== 0) fail(`git ${args.join(' ')} failed (${result.status})`)
}

const lockPath = join(repoRoot, 'dsh', 'upstream.lock.json')
if (!existsSync(lockPath)) fail('dsh/upstream.lock.json is missing')
const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
const tag = tagArg || lock.workbench?.tag
if (!tag) fail('dsh/upstream.lock.json has no workbench.tag')
const target = join(repoRoot, '.build', 'vscode-upstream', tag)

if (force && existsSync(target)) {
	console.log(`removing ${relative(repoRoot, target)} (--force)`)
	rmSync(target, { recursive: true, force: true })
}

if (!existsSync(join(target, '.git'))) {
	console.log(`cloning pristine vscode ${tag} → ${relative(repoRoot, target)}`)
	git(['clone', '--filter=blob:none', '--no-checkout', '--depth', '1', '--branch', tag, REPO, target])
}

// Resolve the tag's commit (fetches the tag when the clone is shallow).
git(['-C', target, 'fetch', '--depth', '1', 'origin', 'refs/tags/' + tag])
git(['-C', target, 'sparse-checkout', 'init', '--cone'])
git(['-C', target, 'sparse-checkout', 'set', 'src', 'build', 'extensions', 'resources', 'test'])
git(['-C', target, 'checkout', '--force', 'FETCH_HEAD'])

const head = spawnSync('git', ['-C', target, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
if (head.status !== 0) fail('cannot resolve HEAD after checkout')
const commit = head.stdout.trim()
for (const dir of ['src', 'build', 'extensions', 'resources', 'test']) {
	if (!existsSync(join(target, dir))) fail(`missing ${dir}/ in upstream cache ${target}`)
}
console.log(`pristine vscode upstream ready: ${commit.slice(0, 12)} (${tag}) → ${relative(repoRoot, target)}`)
