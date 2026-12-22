#!/usr/bin/env node
/**
 * dsh-upstream-adopt.mjs — adopt a resolved patch set as the overlay for a new upstream tag.
 *
 * The Phase 3 switch, in one reviewed step:
 *   1. verify every patch in <dir> applies to the pristine new-tag files (git apply --check)
 *   2. copy them over dsh/workbench-overlays/patches/ (by manifest id)
 *   3. stamp manifest patches with lastVerifiedTag = <tag> (and drop rows with no patch file)
 *   4. point dsh/upstream.lock.json at the new tag/cache
 * Default is a dry run; `--apply` performs the writes. Version pins (packageManager, distro hash,
 * electron target, dependency ranges) are NOT touched here — they are a separate version-point commit.
 *
 * Usage: node scripts/dsh-upstream-adopt.mjs --tag 1.151.1 --patches <dir> [--apply]
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { repoRoot } from './dsh-upstream-materialize.mjs'

const args = process.argv.slice(2)
const tag = args.includes('--tag') ? args[args.indexOf('--tag') + 1] : null
const patchDirArg = args.includes('--patches') ? args[args.indexOf('--patches') + 1] : null
const apply = args.includes('--apply')
if (!tag || !patchDirArg) { console.error('usage: dsh-upstream-adopt.mjs --tag <tag> --patches <dir> [--apply]'); process.exit(2) }
const patchDir = path.resolve(repoRoot, patchDirArg)
const lockPath = path.join(repoRoot, 'dsh/upstream.lock.json')
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
const manifestPath = path.join(overlay, 'manifest.json')
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
const theirsRoot = path.join(repoRoot, '.build/vscode-upstream', tag)
if (!fs.existsSync(theirsRoot)) { console.error('missing upstream cache: ' + theirsRoot); process.exit(2) }
if (!fs.existsSync(patchDir)) { console.error('missing patch dir: ' + patchDir); process.exit(2) }

const available = new Map()
for (const f of fs.readdirSync(patchDir)) if (f.endsWith('.patch')) available.set(f.replace(/\.patch$/, ''), path.join(patchDir, f))
const missing = manifest.patches.filter((p) => !available.has(p.id))
const extra = [...available.keys()].filter((id) => !manifest.patches.some((p) => p.id === id))

// 1. verify against pristine files
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adopt-'))
let verified = 0
const bad = []
try {
  for (const p of manifest.patches) {
    const src = path.join(theirsRoot, p.target)
    if (!fs.existsSync(src)) continue
    const dst = path.join(tmp, p.target)
    fs.mkdirSync(path.dirname(dst), { recursive: true })
    const buf = fs.readFileSync(src)
    fs.writeFileSync(dst, buf.includes(0) ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'))
  }
  execFileSync('git', ['init', '-q'], { cwd: tmp, env: { ...process.env, GIT_DIR: path.join(tmp, '.git') }, stdio: 'pipe' })
  for (const [id, file] of available) {
    try { execFileSync('git', ['apply', '--check', '--whitespace=nowarn', file], { cwd: tmp, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(tmp) }, stdio: 'pipe' }); verified++ }
    catch (error) { bad.push(id + ': ' + String(error.stderr || '').split('\n')[0]) }
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }

const plan = { tag, from: lock.workbench.tag, patchDir: path.relative(repoRoot, patchDir), patchesInSet: available.size, verified, failed: bad.length, missingFromSet: missing.map((p) => p.id), extraInSet: extra, apply }
console.log(JSON.stringify(plan, null, 2))
if (bad.length) console.log('failed:', bad.slice(0, 10))
if (!apply) { console.log('\n(dry run — re-run with --apply to write the overlay + lock)'); process.exit(bad.length ? 1 : 0) }
if (bad.length || missing.length) { console.error('adopt refused: patch set is incomplete or a patch does not apply'); process.exit(1) }

// 2. copy patches
for (const p of manifest.patches) {
  const src = available.get(p.id)
  if (!src) continue
  fs.copyFileSync(src, path.join(overlay, 'patches', (p.file || p.id + '.patch')))
  p.lastVerifiedTag = tag
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
// 3. move the lock pointer
lock.workbench.tag = tag
lock.workbench.cache = '.build/vscode-upstream/' + tag
lock.generatedAt = new Date().toISOString()
fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
console.error('adopted ' + available.size + ' patches for ' + tag + '; next: node scripts/dsh-upstream-materialize.mjs && node scripts/dsh-upstream-verify.mjs')
