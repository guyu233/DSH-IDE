#!/usr/bin/env node
/**
 * dsh-workbench-upgrade.mjs — AO-18 three-way replay of a newer upstream VS Code tree
 * onto this repository's workbench tree (packages/workbench/{src,build,extensions,resources,test}).
 *
 * base   = .build/vscode-upstream/<base>    (pure upstream tree of the old baseline)
 * theirs = .build/vscode-upstream/<theirs>  (pure upstream tree of the new baseline)
 * ours   = packages/workbench               (local tree, with DSH layers + stock patches)
 *
 * Never overwrites the whole tree: every file is classified individually:
 *   - local unchanged, upstream changed     -> fast-forward to theirs
 *   - local unchanged, upstream unchanged   -> same
 *   - local unchanged, upstream deleted     -> delete locally
 *   - local added, upstream missing         -> keep local
 *   - local added, upstream also added      -> CONFLICT (keep local, manual review)
 *   - local deleted, upstream unchanged     -> keep deleted
 *   - local deleted, upstream changed       -> REVIEW (keep deleted, manual review)
 *   - local changed, upstream unchanged     -> keep local (local stock patch)
 *   - both changed                          -> git merge-file (clean merge -> merged; else conflict)
 *
 * Usage:
 *   node scripts/dsh-workbench-upgrade.mjs --dry-run [--base 1.148.0] [--theirs 1.151.1]
 *   node scripts/dsh-workbench-upgrade.mjs --apply
 * Report: .build/dsh-workbench-upgrade-report.json
 */
import { execFileSync, execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'

const repoRoot = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const argv = process.argv.slice(2)
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback }
const has = (name) => argv.includes(name)
const apply = has('--apply')
const dryRun = !apply || has('--dry-run')
const base = arg('--base', '1.148.0')
const theirs = arg('--theirs', '1.151.1')
const dirs = ['src', 'build', 'extensions', 'resources', 'test']
const upRoot = join(repoRoot, '.build', 'vscode-upstream')
const baseDir = join(upRoot, base)
const theirsDir = join(upRoot, theirs)
const oursDir = join(repoRoot, 'packages', 'workbench')
const reportPath = arg('--report', '.build/dsh-workbench-upgrade-report.json')

for (const [label, d] of [['base', baseDir], ['theirs', theirsDir], ['ours', oursDir]]) {
  if (!existsSync(d)) { console.error(`missing ${label} tree: ${d}`); process.exit(2) }
}
const lsFiles = (gitDir) => execFileSync('git', ['-C', gitDir, 'ls-files', '-z', '--', ...dirs], { maxBuffer: 1024 * 1024 * 512 }).toString('utf8').split('\0').filter(Boolean)
const baseFiles = lsFiles(baseDir)
const theirsFiles = lsFiles(theirsDir)
const all = new Set([...baseFiles, ...theirsFiles])

const readMaybe = (p) => { try { return readFileSync(p) } catch { return null } }
const isBinary = (buf) => buf !== null && buf.includes(0)
// Normalize BOM + CRLF without re-encoding binary bytes; remote upstream checkouts may use CRLF.
const normBuf = (buf) => {
  if (buf === null) return null
  if (isBinary(buf)) return buf
  let s = buf.toString('utf8')
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1)
  return Buffer.from(s.replace(/\r\n/g, '\n'), 'utf8')
}
const sha = (buf) => (buf === null ? null : createHash('sha256').update(buf).digest('hex'))
const normText = (buf) => normBuf(buf).toString('utf8')

const entries = []
const counts = {}
const bump = (k) => { counts[k] = (counts[k] || 0) + 1 }
const tmp = mkdtempSync(join(tmpdir(), 'dsh-wb-upgrade-'))

function mergeTextSync(oursBuf, baseBuf, theirsBuf, idx) {
  const dir = join(tmp, String(idx))
  mkdirSync(dir, { recursive: true })
  const po = join(dir, 'ours'), pb = join(dir, 'base'), pt = join(dir, 'theirs')
  writeFileSync(po, normBuf(oursBuf)); writeFileSync(pb, normBuf(baseBuf)); writeFileSync(pt, normBuf(theirsBuf))
  try {
    const out = execFileSync('git', ['merge-file', '-p', '--diff3', '-L', 'ours', '-L', 'base', '-L', 'theirs', po, pb, pt], { maxBuffer: 1024 * 1024 * 128 })
    return { clean: true, merged: out }
  } catch (error) {
    if (error.status !== undefined && error.status > 0 && error.status < 128 && error.stdout) return { clean: false, merged: error.stdout }
    throw error
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

// Pass 1: classify without spawning git; queue both-changed text candidates.
const candidates = []
let idx = 0
for (const rel of [...all].sort()) {
  const bp = join(baseDir, rel), tp = join(theirsDir, rel), op = join(oursDir, rel)
  const b = readMaybe(bp), t = readMaybe(tp), o = readMaybe(op)
  const nb = sha(normBuf(b)), no = sha(normBuf(o)), nt = sha(normBuf(t))
  const rec = { path: rel, action: null }
  if (nb === null && no === null) {
    rec.action = 'add-upstream'
    if (apply) { mkdirSync(dirname(op), { recursive: true }); writeFileSync(op, normBuf(t)) }
  } else if (nb === null && no !== null) {
    if (t !== null) { rec.action = 'conflict-both-added'; rec.note = 'local added and upstream added the same path; kept local' }
    else rec.action = 'keep-local-new'
  } else if (nb !== null && no === null) {
    if (t === null || nt === nb) rec.action = 'keep-deleted'
    else { rec.action = 'review-deleted-upstream-changed'; rec.note = 'local deleted; upstream changed this file — kept deleted for manual review' }
  } else {
    const localChanged = no !== nb
    const theirsChanged = nt !== nb
    if (t === null) {
      if (!localChanged) { rec.action = 'delete-upstream'; if (apply) { try { rmSync(op) } catch {} } }
      else { rec.action = 'review-upstream-deleted-local-changed'; rec.note = 'upstream deleted; local changed — kept local' }
    } else if (!localChanged && !theirsChanged) rec.action = 'same'
    else if (!localChanged && theirsChanged) { rec.action = 'fast-forward'; if (apply) writeFileSync(op, normBuf(t)) }
    else if (localChanged && !theirsChanged) rec.action = 'keep-local'
    else if (no === nt) rec.action = 'same-both-changed-equally'
    else if (isBinary(b) || isBinary(t) || isBinary(o)) { rec.action = 'conflict-binary'; rec.note = 'binary file changed on both sides; kept local' }
    else { candidates.push({ rec, b, t, o, op, rel }) }
  }
  if (rec.action) { bump(rec.action); entries.push(rec) }
}

// Pass 2: three-way text merge for both-changed files (git merge-file). Use async concurrency.
const runMerge = (c) => new Promise((resolvePromise) => {
  const dir = join(tmp, String(idx++))
  mkdirSync(dir, { recursive: true })
  const po = join(dir, 'ours'), pb = join(dir, 'base'), pt = join(dir, 'theirs')
  writeFileSync(po, normBuf(c.o)); writeFileSync(pb, normBuf(c.b)); writeFileSync(pt, normBuf(c.t))
  execFile('git', ['merge-file', '-p', '--diff3', '-L', 'ours', '-L', 'base', '-L', 'theirs', po, pb, pt], { maxBuffer: 1024 * 1024 * 128, encoding: 'buffer' }, (error, stdout, stderr) => {
    rmSync(dir, { recursive: true, force: true })
    if (!error) return resolvePromise({ clean: true, merged: stdout })
    if (typeof error.code === 'number' && error.code > 0 && error.code < 128) return resolvePromise({ clean: false, merged: stdout })
    return resolvePromise({ error: String(error.message || error), merged: stdout })
  })
})
const pool = async () => {
  let next = 0
  const worker = async () => {
    while (next < candidates.length) {
      const c = candidates[next++]
      const m = await runMerge(c)
      if (m.error) { c.rec.action = 'merge-error'; c.rec.note = m.error }
      else if (m.clean) { c.rec.action = 'merged-clean'; if (apply) writeFileSync(c.op, m.merged) }
      else { c.rec.action = 'conflict'; c.rec.conflicts = (m.merged.toString('utf8').match(/^<<<<<<< /gm) || []).length; if (apply) writeFileSync(c.op, m.merged) }
      bump(c.rec.action); entries.push(c.rec)
      if (next % 100 === 0) console.error(`merged ${next}/${candidates.length}`)
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
}
await pool()
rmSync(tmp, { recursive: true, force: true })
entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

const report = {
  schema: 1, kind: 'dsh-workbench-upgrade', generatedAt: new Date().toISOString(),
  base, theirs, mode: apply ? 'apply' : 'dry-run',
  dirs, scanned: entries.length, counts,
  baseHead: execFileSync('git', ['-C', baseDir, 'rev-parse', 'HEAD']).toString('utf8').trim(),
  theirsHead: execFileSync('git', ['-C', theirsDir, 'rev-parse', 'HEAD']).toString('utf8').trim(),
  entries,
}
const reportAbs = resolve(repoRoot, reportPath)
mkdirSync(dirname(reportAbs), { recursive: true })
writeFileSync(reportAbs, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ mode: report.mode, base, theirs, scanned: report.scanned, counts, report: reportPath }, null, 2))
