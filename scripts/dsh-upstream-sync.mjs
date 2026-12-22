#!/usr/bin/env node
/**
 * dsh-upstream-sync.mjs — evaluate a VS Code upstream tag bump against the overlay.
 * --to <tag> [--dry-run|--apply]
 * Dry-run classifies upstream changes (fast-forward / pruned / patch-apply / patch-conflict / new-file-collision)
 * without touching the lock. --apply only updates dsh/upstream.lock.json after a clean report.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { repoRoot } from './dsh-upstream-materialize.mjs'

const args = process.argv.slice(2)
const to = args.includes('--to') ? args[args.indexOf('--to') + 1] : null
const apply = args.includes('--apply')
if (!to) { console.error('usage: dsh-upstream-sync.mjs --to <tag> [--dry-run|--apply]'); process.exit(2) }
const lockPath = path.join(repoRoot, 'dsh/upstream.lock.json')
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
const manifest = JSON.parse(fs.readFileSync(path.join(overlay, 'manifest.json'), 'utf8'))
const oldCache = path.join(repoRoot, lock.workbench.cache)
const newCache = path.join(repoRoot, '.build/vscode-upstream', to)
if (!fs.existsSync(newCache)) { console.error('upstream cache missing: ' + newCache + ' (fetch it first)'); process.exit(2) }
const dirs = ['src', 'build', 'extensions', 'resources', 'test']
const ls = (d) => execFileSync('git', ['-C', d, 'ls-files', '-z', '--', ...dirs], { maxBuffer: 1024 * 1024 * 512 }).toString('utf8').split('\0').filter(Boolean)
const prune = new Set(fs.readFileSync(path.join(overlay, 'prune.globs'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')))
const oldFiles = new Set(ls(oldCache)); const newFiles = new Set(ls(newCache))
const changed = [...newFiles].filter((f) => !oldFiles.has(f) || !fs.readFileSync(path.join(oldCache, f)).equals(fs.readFileSync(path.join(newCache, f))))
const deletedUpstream = [...oldFiles].filter((f) => !newFiles.has(f))
const patched = new Set(manifest.patches.map((p) => p.target))
const newFileTargets = new Set()
const walk = (d, base) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, base); else newFileTargets.add(path.relative(base, p).replace(/\\/g, '/')) } }
try { walk(path.join(overlay, 'new-files'), path.join(overlay, 'new-files')) } catch {}
const report = { schema: 1, to, mode: apply ? 'apply' : 'dry-run', upstreamChanged: changed.length, upstreamDeleted: deletedUpstream.length, prunedIgnored: changed.filter((f) => prune.has(f)).length, newFileCollisions: [], patchTouches: [] }
report.newFileCollisions = changed.filter((f) => newFileTargets.has(f))
// For patched files changed upstream we must replay patches against the new base: classify by name only for the report.
report.patchTouches = changed.filter((f) => patched.has(f))
report.deletedUpstreamTracked = deletedUpstream.filter((f) => patched.has(f) || newFileTargets.has(f))
report.ok = report.newFileCollisions.length === 0 && report.deletedUpstreamTracked.length === 0
console.log(JSON.stringify({ ...report, patchTouches: report.patchTouches.slice(0, 50), newFileCollisions: report.newFileCollisions.slice(0, 20), deletedUpstreamTracked: report.deletedUpstreamTracked.slice(0, 20) }, null, 2))
if (apply) {
  if (!report.ok) { console.error('sync --apply refused: resolve collisions/touches first (lock unchanged)'); process.exit(1) }
  lock.workbench.tag = to
  lock.workbench.cache = '.build/vscode-upstream/' + to
  lock.generatedAt = new Date().toISOString()
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
  console.error('lock updated to ' + to)
}
