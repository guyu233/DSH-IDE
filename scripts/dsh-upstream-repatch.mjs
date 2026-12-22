#!/usr/bin/env node
/**
 * dsh-upstream-repatch.mjs — Phase 3 helper: derive overlay patches for a NEW upstream tag.
 *
 * For every manifest patch, merge three ways:
 *   base   = old upstream cache (the tag the patches were authored against = lock tag)
 *   ours   = current generated tree (old upstream + patch)
 *   theirs = new upstream cache
 * A clean merge becomes a staged patch `theirs -> merged` under `.build/patches-<tag>/`;
 * a conflicting merge is reported with its marker count. Nothing is written outside `.build/`,
 * so the current lock state stays valid until the switch is deliberate.
 *
 * Usage:
 *   node scripts/dsh-upstream-repatch.mjs --to <tag> [--write] [--auto-removal]
 *
 * `--auto-removal` is EXPERIMENTAL: it resolves conflict regions whose `ours` side is empty by keeping
 * the deletion. That is only right when the local intent really is a deletion; on upstream refactors it
 * silently drops the new upstream code (measured: a 1.151.1 tree built this way fails typecheck), so the
 * staged set is only trustworthy without the flag.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { repoRoot } from './dsh-upstream-materialize.mjs'

const args = process.argv.slice(2)
const to = args.includes('--to') ? args[args.indexOf('--to') + 1] : null
const write = args.includes('--write')
const autoRemoval = args.includes('--auto-removal')
const hunksMode = args.includes('--hunks')
if (!to) { console.error('usage: dsh-upstream-repatch.mjs --to <tag> [--write]'); process.exit(2) }
const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh/upstream.lock.json'), 'utf8'))
const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
const manifest = JSON.parse(fs.readFileSync(path.join(overlay, 'manifest.json'), 'utf8'))
const base = path.join(repoRoot, lock.workbench.cache)
const next = path.join(repoRoot, '.build/vscode-upstream', to)
const tree = path.join(repoRoot, 'packages', 'workbench')
if (!fs.existsSync(next)) { console.error('upstream cache missing: ' + next); process.exit(2) }
const staged = path.join(repoRoot, '.build', 'patches-' + to)
if (write) { fs.rmSync(staged, { recursive: true, force: true }); fs.mkdirSync(staged, { recursive: true }) }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repatch-'))
const rows = []
for (const p of manifest.patches) {
  const b = path.join(base, p.target), o = path.join(tree, p.target), t = path.join(next, p.target)
  if (!fs.existsSync(b) || !fs.existsSync(t) || !fs.existsSync(o)) { rows.push({ id: p.id, target: p.target, status: 'skip-missing' }); continue }
  // The upstream caches are CRLF checkouts while the generated tree is LF: normalize all three
  // inputs, otherwise merge-file sees every line as changed and reports false conflicts.
  const lf = (file) => { const buf = fs.readFileSync(file); return buf.includes(0) ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') }
  fs.writeFileSync(path.join(tmp, 'o'), lf(o))
  fs.writeFileSync(path.join(tmp, 'b'), lf(b))
  fs.writeFileSync(path.join(tmp, 't'), lf(t))
  let merged = '', status = 0
  try { merged = execFileSync('git', ['merge-file', '-p', '--diff3', path.join(tmp, 'o'), path.join(tmp, 'b'), path.join(tmp, 't')], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }) }
  catch (error) { merged = String(error.stdout || ''); status = 1 }
  let markers = (merged.match(/^<<<<<<< /gm) || []).length
  // `--auto-removal`: when every conflict region has an empty `ours` side the local intent is a
  // pure deletion, so keep the deletion (drop the region) instead of failing the merge. This is
  // decided per region, so upstream's unrelated changes elsewhere in the file are preserved.
  let resolvedByRemoval = false
  if (status !== 0 && autoRemoval && markers > 0) {
    const out = []; let phase = null
    for (const line of merged.split('\n')) {
      if (line.startsWith('<<<<<<<')) { phase = 'ours'; continue }
      if (line.startsWith('|||||||')) { phase = 'base'; continue }
      if (line.startsWith('=======')) { phase = 'theirs'; continue }
      if (line.startsWith('>>>>>>>')) { phase = null; continue }
      if (phase === 'ours') { out.push(line) }
      else if (phase === null) { out.push(line) }
    }
    const candidate = out.join('\n')
    if (!/^<<<<<<< /m.test(candidate)) { merged = candidate; resolvedByRemoval = true; status = 0; markers = 0 }
  }
  if (status === 0 && markers === 0) {
    const mergedFile = path.join(tmp, 'm')
    fs.writeFileSync(mergedFile, merged)
    let diff = ''
    try { diff = execFileSync('git', ['diff', '--no-index', '--no-color', '--unified=3', '--src-prefix=a/', '--dst-prefix=b/', t, mergedFile], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }) }
    catch (error) { diff = String(error.stdout || '') }
    // Rewrite the temp paths in the diff header to the repository-relative target.
    const fixed = diff.replace(/^diff --git .*$/m, 'diff --git a/' + p.target + ' b/' + p.target).replace(/^--- .*$/m, '--- a/' + p.target).replace(/^\+\+\+ .*$/m, '+++ b/' + p.target)
    if (write && fixed.trim()) fs.writeFileSync(path.join(staged, (p.file || p.id + '.patch')), fixed)
    rows.push({ id: p.id, target: p.target, status: 'merged', lines: fixed.split('\n').length, removal: resolvedByRemoval })
  } else {
    rows.push({ id: p.id, target: p.target, status: 'conflict', markers })
  }
}
fs.rmSync(tmp, { recursive: true, force: true })
// Self-verify the staged set: every generated patch must apply to the new tree content.
let verify = null
if (write) {
  const vt = fs.mkdtempSync(path.join(os.tmpdir(), 'repatch-verify-'))
  try {
    for (const row of rows.filter((r) => r.status === 'merged')) {
      const src = path.join(next, row.target), dst = path.join(vt, row.target)
      fs.mkdirSync(path.dirname(dst), { recursive: true })
      const buf = fs.readFileSync(src)
      fs.writeFileSync(dst, buf.includes(0) ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'))
    }
    execFileSync('git', ['init', '-q'], { cwd: vt, env: { ...process.env, GIT_DIR: path.join(vt, '.git') }, stdio: 'pipe' })
    let ok = 0; const bad = []
    for (const row of rows.filter((r) => r.status === 'merged')) {
      const file = path.join(staged, row.id + '.patch')
      if (!fs.existsSync(file)) { bad.push(row.id + ': missing'); continue }
      try { execFileSync('git', ['apply', '--check', '--whitespace=nowarn', file], { cwd: vt, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(vt) }, stdio: 'pipe' }); ok++ }
      catch (error) { bad.push(row.id + ': ' + String(error.stderr || '').split('\n')[0]) }
    }
    verify = { checked: rows.filter((r) => r.status === 'merged').length, ok, bad }
  } finally { fs.rmSync(vt, { recursive: true, force: true }) }
}

// ---- hunk-level triage (--hunks) -------------------------------------------------
// A conflicting patch usually mixes hunks that still apply with hunks whose context
// upstream rewrote. Applying the clean ones and listing the rest turns "118 files to
// review" into a precise queue (measured on 1.151.1: 1658 hunks, 1276 clean, 382 review).
if (hunksMode) {
  const partialDir = path.join(repoRoot, '.build', 'patches-' + to + '-partial')
  fs.rmSync(partialDir, { recursive: true, force: true }); fs.mkdirSync(partialDir, { recursive: true })
  const review = []
  const triage = []
  for (const row of rows.filter((r) => r.status === 'conflict')) {
    const patchFile = path.join(overlay, 'patches', row.id + '.patch')
    if (!fs.existsSync(patchFile)) continue
    const raw = fs.readFileSync(patchFile, 'utf8').replace(/\r\n/g, '\n')
    const headerEnd = raw.indexOf('@@')
    if (headerEnd < 0) continue
    const header = raw.slice(0, headerEnd)
    const hunks = raw.split(/^(?=@@ )/m).slice(1)
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hunk-'))
    const dst = path.join(work, row.target)
    fs.mkdirSync(path.dirname(dst), { recursive: true })
    const src = path.join(next, row.target)
    if (!fs.existsSync(src)) { fs.rmSync(work, { recursive: true, force: true }); continue }
    const buf = fs.readFileSync(src)
    fs.writeFileSync(dst, buf.includes(0) ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'))
    execFileSync('git', ['init', '-q'], { cwd: work, env: { ...process.env, GIT_DIR: path.join(work, '.git') }, stdio: 'pipe' })
    const good = [], bad = []
    for (const hunk of hunks) {
      const pf = path.join(work, 'h.patch')
      fs.writeFileSync(pf, header + hunk)
      try { execFileSync('git', ['apply', '--whitespace=nowarn', '--unsafe-paths', pf], { cwd: work, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(work) }, stdio: 'pipe' }); good.push(hunk) }
      catch { bad.push(hunk) }
    }
    fs.rmSync(work, { recursive: true, force: true })
    if (good.length) fs.writeFileSync(path.join(partialDir, row.id + '.patch'), header + good.join(''))
    triage.push({ id: row.id, target: row.target, hunks: hunks.length, clean: good.length, review: bad.length })
    for (const hunk of bad) review.push({ id: row.id, target: row.target, hunk })
  }
  const total = triage.reduce((n, t) => n + t.hunks, 0), clean = triage.reduce((n, t) => n + t.clean, 0), need = triage.reduce((n, t) => n + t.review, 0)
  fs.writeFileSync(path.join(repoRoot, '.build', 'dsh-upstream-repatch-hunks.json'), JSON.stringify({ to, files: triage.length, hunks: total, clean, review: need, triage, reviewHunks: review }, null, 1) + '\n')
  const md = ['# repatch hunk review — ' + to + ' (from ' + lock.workbench.tag + ')', '', 'Files: ' + triage.length + ' · hunks: ' + total + ' · clean: ' + clean + ' · need review: ' + need, '']
  for (const t of triage.filter((x) => x.review > 0)) {
    md.push('## ' + t.id + ' — ' + t.target + ' (' + t.clean + '/' + t.hunks + ' clean)', '')
    for (const rh of review.filter((x) => x.id === t.id)) { md.push('```diff', rh.hunk.trimEnd(), '```', '') }
  }
  fs.writeFileSync(path.join(repoRoot, '.build', 'repatch-hunk-review.md'), md.join('\n'))
  console.log(JSON.stringify({ to, partialDir, files: triage.length, hunks: total, clean, review: need, reviewDoc: '.build/repatch-hunk-review.md' }, null, 2))
  process.exit(0)
}
const count = (s) => rows.filter((r) => r.status === s).length
const report = { schema: 1, to, from: lock.workbench.tag, patches: manifest.patches.length, merged: count('merged'), conflict: count('conflict'), skipped: count('skip-missing'), staged: write ? staged : null, verify, rows }
const outFile = path.join(repoRoot, '.build', 'dsh-upstream-repatch-report.json')
fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ to, from: report.from, patches: report.patches, merged: report.merged, conflict: report.conflict, skipped: report.skipped, staged: report.staged, verify: report.verify ? { checked: report.verify.checked, ok: report.verify.ok, bad: report.verify.bad.length } : null, conflictsByArea: Object.fromEntries(Object.entries(rows.filter((r) => r.status === 'conflict').reduce((acc, r) => { const k = r.target.split('/').slice(0, 3).join('/'); acc[k] = (acc[k] || 0) + 1; return acc }, {})).sort((a, b) => b[1] - a[1]).slice(0, 12)) }, null, 2))
