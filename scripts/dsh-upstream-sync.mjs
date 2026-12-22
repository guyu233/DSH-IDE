#!/usr/bin/env node
/**
 * dsh-upstream-sync.mjs — evaluate (and optionally adopt) a VS Code upstream tag bump
 * against the overlay (plan 35 §5.2).
 *
 * Usage:
 *   node scripts/dsh-upstream-sync.mjs --to <tag> [--dry-run]   # report only, never writes the lock
 *   node scripts/dsh-upstream-sync.mjs --to <tag> --apply       # only when the report is clean
 *
 * The report is a real replay: the overlay (prune → new-files/fork → transforms → patches) is
 * materialized against the new upstream cache in a temp directory. Patches that no longer apply
 * are listed by id/target with the git-apply error; transform targets missing from the new
 * upstream, new-file collisions and deleted tracked targets are listed separately.
 */
import fs from 'node:fs'
import path from 'node:path'
import { repoRoot, materialize, loadPrune } from './dsh-upstream-materialize.mjs'

const args = process.argv.slice(2)
const toArg = args.includes('--to') ? args[args.indexOf('--to') + 1] : null
const apply = args.includes('--apply')
if (!toArg) { console.error('usage: dsh-upstream-sync.mjs --to <tag|current> [--dry-run|--apply]'); process.exit(2) }
const lockPath = path.join(repoRoot, 'dsh/upstream.lock.json')
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
// `--to current` replays the overlay against the tag the lock already points at:
// a self-consistency check (0 patch failures expected) doubling as a regression gate.
const to = toArg === 'current' ? lock.workbench.tag : toArg
const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
const manifest = JSON.parse(fs.readFileSync(path.join(overlay, 'manifest.json'), 'utf8'))
const oldCache = path.join(repoRoot, lock.workbench.cache)
const newCache = path.join(repoRoot, '.build/vscode-upstream', to)
if (!fs.existsSync(newCache)) { console.error('upstream cache missing: ' + newCache + ' (fetch it first)'); process.exit(2) }

const DIRS = ['src', 'build', 'extensions', 'resources', 'test']
function walkCache(root) {
  const acc = new Set()
  const go = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) go(p); else acc.add(path.relative(root, p).replace(/\\/g, '/')) } }
  for (const d of DIRS) { const full = path.join(root, d); if (fs.existsSync(full)) go(full) }
  return acc
}
const oldFiles = walkCache(oldCache), newFiles = walkCache(newCache)
const prune = loadPrune(overlay, manifest.pruneFile || 'prune.globs')
const changed = [], added = [], deleted = []
for (const f of newFiles) { if (!oldFiles.has(f)) added.push(f); else if (!fs.readFileSync(path.join(oldCache, f)).equals(fs.readFileSync(path.join(newCache, f)))) changed.push(f) }
for (const f of oldFiles) if (!newFiles.has(f)) deleted.push(f)
const pruned = (f) => prune.isPruned(f)
const prunedIgnored = [...changed, ...added, ...deleted].filter(pruned).length
const changedLive = changed.filter((f) => !pruned(f))
const addedLive = added.filter((f) => !pruned(f))
const deletedLive = deleted.filter((f) => !pruned(f))

const patched = new Set(manifest.patches.map((p) => p.target))
const newFileTargets = []
if (fs.existsSync(path.join(overlay, 'new-files'))) {
  const go = (d, base) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) go(p, base); else newFileTargets.push(path.relative(base, p).replace(/\\/g, '/')) } }
  go(path.join(overlay, 'new-files'), path.join(overlay, 'new-files'))
}
const newFileCollisions = newFileTargets.filter((f) => newFiles.has(f))
const deletedTracked = deletedLive.filter((f) => patched.has(f) || newFileTargets.includes(f))
const transformTargets = (manifest.transforms || []).flatMap((t) => (t.targets || []).map((x) => ({ transform: t.id, target: x })))
const transformTargetsMissing = transformTargets.filter((t) => !newFiles.has(t.target) && !pruned(t.target))
const transformTargetsPruned = transformTargets.filter((t) => pruned(t.target))

// Replay the whole overlay against the new upstream in a temp directory.
const tmp = path.join(repoRoot, '.build', 'sync-replay-' + Date.now())
let replay = { ok: false, error: null, patches: 0, transforms: 0, newFiles: 0, forks: 0, patchFailures: [] }
try {
  const stats = await materialize({ out: tmp, tag: to })
  replay = { ok: stats.patchFailures.length === 0, error: null, patches: stats.patches, applied3way: stats.applied3way || 0, applied3wayIds: stats.applied3wayIds || [], transforms: stats.transforms || 0, newFiles: stats.newFiles, forks: stats.forks || 0, patchFailures: stats.patchFailures.map((f) => ({ id: f.id, target: f.target, error: String(f.error).split('\n')[0].slice(0, 240) })) }
} catch (error) {
  replay.error = String(error?.message || error).slice(0, 400)
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }

const report = {
  schema: 2, to, from: lock.workbench.tag, mode: apply ? 'apply' : 'dry-run',
  upstream: { files: newFiles.size, changed: changed.length, added: added.length, deleted: deleted.length },
  prunedIgnored,
  changedLive: changedLive.length, addedLive: addedLive.length, deletedLive: deletedLive.length,
  patchTouches: changedLive.filter((f) => patched.has(f)),
  newFileCollisions, deletedTracked, transformTargetsMissing, transformTargetsPruned,
  replay,
}
report.ok = report.newFileCollisions.length === 0 && deletedTracked.length === 0 && transformTargetsMissing.length === 0 && replay.ok
const outFile = path.join(repoRoot, '.build', 'dsh-upstream-sync-report.json')
fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ ok: report.ok, to, from: report.from, mode: report.mode, upstream: report.upstream, prunedIgnored: report.prunedIgnored, changedLive: report.changedLive, patchTouches: report.patchTouches.length, newFileCollisions: report.newFileCollisions.slice(0, 20), deletedTracked: report.deletedTracked.slice(0, 20), transformTargetsMissing: report.transformTargetsMissing.slice(0, 20), replay: { ok: replay.ok, error: replay.error, patches: replay.patches, transforms: replay.transforms, newFiles: replay.newFiles, forks: replay.forks, patchFailures: replay.patchFailures.slice(0, 30), patchFailureCount: replay.patchFailures.length } }, null, 2))
if (apply) {
  if (!report.ok) { console.error('sync --apply refused: report is not clean (lock unchanged)'); process.exit(1) }
  lock.workbench.tag = to
  lock.workbench.cache = '.build/vscode-upstream/' + to
  lock.generatedAt = new Date().toISOString()
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
  console.error('lock updated to ' + to + ' — now run: node scripts/dsh-upstream-materialize.mjs && node scripts/dsh-upstream-verify.mjs')
}
if (!report.ok) process.exit(1)
