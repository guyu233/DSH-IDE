#!/usr/bin/env node
/**
 * dsh-upstream-verify.mjs — verify the workbench overlay source of truth.
 *
 * Checks:
 *   - manifest integrity (patch/fork/prune collisions, metadata present)
 *   - patch budget (default: patched files <= 40, chat patches = 0; env override)
 *   - materialized tree matches a fresh clean materialization (or --out <dir>)
 *
 * Usage:
 *   node scripts/dsh-upstream-verify.mjs [--out <materialized-dir>] [--budget]
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { repoRoot, materialize, loadPrune } from './dsh-upstream-materialize.mjs'

const args = process.argv.slice(2)
const wantOut = args.includes('--out') ? path.resolve(repoRoot, args[args.indexOf('--out') + 1]) : path.join(repoRoot, 'packages', 'workbench')
const budgetMode = args.includes('--budget')
const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh/upstream.lock.json'), 'utf8'))
const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
const manifest = JSON.parse(fs.readFileSync(path.join(overlay, 'manifest.json'), 'utf8'))
const errors = []

// 1. manifest integrity
const prune = loadPrune(overlay, manifest.pruneFile || 'prune.globs')
const pruneSet = { has: (rel) => prune.isPruned(rel) }
for (const p of manifest.patches) {
  if (!p.id || !p.target || !p.reason) errors.push('patch metadata incomplete: ' + JSON.stringify(p).slice(0, 120))
  if (pruneSet.has(p.target)) errors.push('collision: patch target also pruned: ' + p.target)
  if (!fs.existsSync(path.join(overlay, 'patches', (p.file || p.id + '.patch')))) errors.push('missing patch file for ' + p.id)
}
for (const f of manifest.forks || []) {
  if (!fs.existsSync(path.join(overlay, 'fork', f.target))) errors.push('missing fork file: ' + f.target)
  if (pruneSet.has(f.target)) errors.push('collision: fork target also pruned: ' + f.target)
}
if (fs.existsSync(path.join(overlay, 'new-files'))) {
  const walk = (d, base) => { const a = []; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) a.push(...walk(p, base)); else a.push(path.relative(base, p).replace(/\\/g, '/')) } return a }
  for (const rel of walk(path.join(overlay, 'new-files'), path.join(overlay, 'new-files'))) {
    // Prune applies to the upstream tree only; a product new-file wins over a prune pattern.
    // Collision is only a same-path upstream file (checked below against the upstream cache).
    const upCache = path.join(repoRoot, '.build/vscode-upstream', lock.workbench.tag)
    // DSH-owned root manifests intentionally sit next to the upstream engine tree.
    const productRootFile = rel === 'package.json' || rel === 'product.json'
    if (!productRootFile && fs.existsSync(path.join(upCache, rel))) errors.push('collision: new-file exists upstream: ' + rel)
  }
}

// 1b. transforms: files exist, targets declare a reason, no target also pruned/patched/forked
const patchedSet = new Set(manifest.patches.map((p) => p.target))
const forkedSet = new Set((manifest.forks || []).map((f) => f.target))
const transformTargets = new Set()
for (const t of manifest.transforms || []) {
  if (!t.id || !t.reason) errors.push('transform metadata incomplete: ' + JSON.stringify(t).slice(0, 120))
  const tf = path.join(overlay, 'transforms', t.file || t.id + '.mjs')
  if (!fs.existsSync(tf)) errors.push('missing transform file: ' + (t.file || t.id))
  for (const rel of t.targets || []) {
    if (pruneSet.has(rel)) errors.push('collision: transform target also pruned: ' + rel)
    if (patchedSet.has(rel)) errors.push('collision: transform target also patched: ' + rel)
    if (forkedSet.has(rel)) errors.push('collision: transform target also forked: ' + rel)
    transformTargets.add(rel)
  }
}
if (transformTargets.size !== [...transformTargets].length) errors.push('duplicate transform target: ' + [...transformTargets].length)

// 2. budget
const patchFiles = manifest.patches.map((p) => p.target)
const chatPatches = patchFiles.filter((t) => t.includes('/contrib/chat/'))
// G7 fourth ratchet: total changed lines. A batch can halve the patched-file count while
// doubling the diff, which the other axes cannot see.
const countPatchLines = () => {
	let total = 0
	for (const p of manifest.patches) {
		const file = path.join(overlay, 'patches', p.file || p.id + '.patch')
		if (!fs.existsSync(file)) continue
		for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
			if (line.startsWith('+++') || line.startsWith('---')) continue
			if (line.startsWith('+') || line.startsWith('-')) total++
		}
	}
	return total
}
const patchLines = countPatchLines()
// G7 hot-path axis: the exit target wants the high-churn families at zero.
const HOT_PATH_SEGMENTS = ['/contrib/chat/', '/platform/agentHost/', '/contrib/agents/']
const hotPathPatches = patchFiles.filter((t) => HOT_PATH_SEGMENTS.some((seg) => t.includes(seg)))
const budget = manifest.budget || { maxPatchedFiles: 40, maxChatPatches: 0 }
// One target must carry at most one patch record: two records on the same file silently
// inflate the count the ratchet depends on (found 033/905 and 239/904, merged in batch29).
const patchCounts = new Map()
for (const t of patchFiles) patchCounts.set(t, (patchCounts.get(t) || 0) + 1)
for (const [t, n] of patchCounts) if (n > 1) errors.push('duplicate patch target (' + n + ' records): ' + t)
if (budgetMode) {
  if (patchFiles.length > budget.maxPatchedFiles) errors.push('patch budget exceeded: ' + patchFiles.length + ' > ' + budget.maxPatchedFiles)
  if (chatPatches.length > budget.maxChatPatches) errors.push('chat direct patches: ' + chatPatches.length + ' > ' + budget.maxChatPatches)
  // forks are whole-file replacements: moving a patch into fork/ must not evade the ratchet.
  if (typeof budget.maxForkedFiles === 'number' && (manifest.forks || []).length > budget.maxForkedFiles) {
    errors.push('fork budget exceeded: ' + (manifest.forks || []).length + ' > ' + budget.maxForkedFiles)
  }
  if (typeof budget.maxPatchLines === 'number' && patchLines > budget.maxPatchLines) {
    errors.push('patch line budget exceeded: ' + patchLines + ' > ' + budget.maxPatchLines)
  }
  if (typeof budget.maxHotPathPatches === 'number' && hotPathPatches.length > budget.maxHotPathPatches) {
    errors.push('hot-path patch budget exceeded: ' + hotPathPatches.length + ' > ' + budget.maxHotPathPatches)
  }
}

// 3. fresh materialize into temp and compare with target (normalized EOL; worktree may be CRLF)
const tmp = path.join(repoRoot, '.build', 'verify-mat-' + Date.now())
let stats
try {
  stats = await materialize({ out: tmp })
  if (stats.transformNoop && stats.transformNoop.length) errors.push('transform noop (anchor drifted): ' + stats.transformNoop.slice(0, 5).map((x) => x.id + ':' + x.target).join(', '))
  const isLocalArtifact = (rel) => rel.split('/').some((seg) => seg === 'node_modules' || seg === '.bin' || seg === '.pnpm') || rel.endsWith('.tsbuildinfo')
  const walk = (root) => { const a = []; const go = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) go(p); else { const rel = path.relative(root, p).replace(/\\/g, '/'); if (!isLocalArtifact(rel)) a.push(rel); } } }; go(root); return a }
  const norm = (p) => { const b = fs.readFileSync(p); if (b.includes(0)) return b; let s = b.toString('utf8'); if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1); return Buffer.from(s.replace(/\r\n/g, '\n'), 'utf8') }
  // Expected files come from the fresh materialization itself (upstream - prune + patches + forks + new-files).
  // Local install/build artifacts in the target (node_modules, dist, tsbuildinfo) are ignored for drift comparison.
  const a = walk(wantOut), b = walk(tmp)
  // Known local-only generated/ignored files that were never part of the overlay:
  // codicon.ttf (built from @vscode/codicons), colorize test fixture output, stray npm lockfile.
  const localOnly = new Set([
    'src/vs/base/browser/ui/codicons/codicon/codicon.ttf',
    'extensions/vscode-colorize-tests/test/colorize-fixtures/test.log',
    'test/mcp/package-lock.json',
  ])
  const isBuildOutput = (rel) => localOnly.has(rel) || rel.split('/').some((seg) => seg === 'node_modules' || seg === '.bin' || seg === '.pnpm' || seg === 'dist') || rel.endsWith('.tsbuildinfo')
  const aGen = a.filter((f) => !isBuildOutput(f))
  const sb = new Set(b), sa = new Set(aGen)
  const onlyA = aGen.filter((f) => !sb.has(f)), onlyB = b.filter((f) => !sa.has(f))
  const diff = []
  for (const f of aGen) { if (!sb.has(f)) continue; if (!norm(path.join(wantOut, f)).equals(norm(path.join(tmp, f)))) diff.push(f) }
  if (onlyA.length) errors.push('workbench tree has extra files not produced by overlay: ' + onlyA.slice(0, 8).join(', '))
  if (onlyB.length) errors.push('materialized output missing in workbench: ' + onlyB.slice(0, 8).join(', '))
  if (diff.length) errors.push('materialized differs from overlay output: ' + diff.slice(0, 10).join(', '))
  console.log(JSON.stringify({ ok: errors.length === 0, errors: errors.slice(0, 20), patches: stats.patches, patchFailures: stats.patchFailures.length, forks: stats.forks || 0, newFiles: stats.newFiles, patchedFiles: patchFiles.length, chatPatches: chatPatches.length, hotPathPatches: hotPathPatches.length, patchLines, compared: a.length }, null, 2))
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
if (errors.length) process.exit(1)
