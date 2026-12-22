#!/usr/bin/env node
/**
 * dsh-upstream-regen.mjs — regenerate the overlay patch set for a target upstream tag
 * from a resolved tree.
 *
 * After conflicts are resolved in `.build/phase3c` (an upstream-<tag> tree with the overlay
 * applied by hand), each patch becomes `diff(theirs, resolved)`. A resolved file that equals
 * upstream makes the patch unnecessary and is reported as `empty`.
 *
 * Usage: node .build/ov-regen-1511-patches.mjs [--tag 1.151.1] [--tree .build/phase3c] [--out .build/patches-final]
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const args = process.argv.slice(2)
const tag = args.includes('--tag') ? args[args.indexOf('--tag') + 1] : '1.151.1'
const tree = args.includes('--tree') ? args[args.indexOf('--tree') + 1] : '.build/phase3c'
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : '.build/patches-' + tag + '-final'
const manifest = JSON.parse(fs.readFileSync('dsh/workbench-overlays/manifest.json', 'utf8'))
const theirsRoot = path.join('.build/vscode-upstream', tag)
const hunksPath = path.join('.build', 'dsh-upstream-repatch-hunks.json')
const reviewTargets = new Set(fs.existsSync(hunksPath) ? JSON.parse(fs.readFileSync(hunksPath, 'utf8')).triage.filter((t) => t.review > 0).map((t) => t.target) : [])
fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'regen-'))
const rows = []
for (const p of manifest.patches) {
  const theirs = path.join(theirsRoot, p.target), resolved = path.join(tree, p.target)
  if (!fs.existsSync(theirs)) { rows.push({ id: p.id, target: p.target, status: 'gone-upstream' }); continue }
  if (!fs.existsSync(resolved)) { rows.push({ id: p.id, target: p.target, status: 'missing-resolved' }); continue }
  const a = path.join(tmp, 'a'), b = path.join(tmp, 'b')
  const norm = (file) => { const buf = fs.readFileSync(file); return buf.includes(0) ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') }
  const theirsBuf = norm(theirs), resolvedBuf = norm(resolved)
  if (theirsBuf.equals(resolvedBuf)) {
    // A file whose conflicting hunks were never resolved merely reverted to upstream; that is
    // not proof the patch became obsolete. Only call it 'empty' when the file had no review hunks.
    const hadReview = reviewTargets.has(p.target)
    rows.push({ id: p.id, target: p.target, status: hadReview ? 'empty-needs-check' : 'empty' })
    continue
  }
  fs.writeFileSync(a, theirsBuf); fs.writeFileSync(b, resolvedBuf)
  let diff = ''
  try { diff = execFileSync('git', ['diff', '--no-index', '--no-color', '--unified=3', a, b], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }) }
  catch (error) { diff = String(error.stdout || '') }
  const fixed = diff.replace(/^diff --git .*$/m, 'diff --git a/' + p.target + ' b/' + p.target).replace(/^--- .*$/m, '--- a/' + p.target).replace(/^\+\+\+ .*$/m, '+++ b/' + p.target)
  if (!fixed.trim()) { rows.push({ id: p.id, target: p.target, status: 'empty' }); continue }
  fs.writeFileSync(path.join(outDir, (p.file || p.id + '.patch')), fixed)
  rows.push({ id: p.id, target: p.target, status: 'patch', lines: fixed.split('\n').length })
}
fs.rmSync(tmp, { recursive: true, force: true })
const count = (s) => rows.filter((r) => r.status === s).length
const report = { tag, tree, outDir, patches: rows.length, written: count('patch'), empty: count('empty'), emptyNeedsCheck: count('empty-needs-check'), goneUpstream: count('gone-upstream'), missingResolved: count('missing-resolved'), rows }
fs.writeFileSync(path.join('.build', 'dsh-upstream-regen-report.json'), JSON.stringify(report, null, 1) + '\n')
console.log(JSON.stringify({ tag, outDir, patches: report.patches, written: report.written, empty: report.empty, emptyNeedsCheck: report.emptyNeedsCheck, goneUpstream: report.goneUpstream, missingResolved: report.missingResolved }, null, 2))