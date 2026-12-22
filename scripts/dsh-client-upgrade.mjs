#!/usr/bin/env node
/**
 * dsh-client-upgrade.mjs — OV-4: classify a newer pristine DSH upstream against
 * the current overlay registry. Read-only: never writes sources, registry or baseline.
 *
 * Usage: node scripts/dsh-client-upgrade.mjs [--upstream <dir>] [--report <file>]
 * Exit 1 when any CONFLICT is found.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

export function classifyUpgrade({ repoRoot = repoRootPath(), upstreamDir } = {}) {
  const upstream = upstreamDir || path.join(repoRoot, '.build', 'dsh-upstream', 'packages', 'client')
  if (!fs.existsSync(upstream)) throw new Error('dsh-client-upgrade: pristine upstream missing: ' + upstream + ' (run node scripts/fetch-dsh-upstream.mjs)')
  const registry = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json'), 'utf8'))
  const rows = []
  for (const [pkg, entry] of Object.entries(registry.packages)) {
    for (const [rel, row] of Object.entries(entry.files)) {
      const up = path.join(upstream, pkg, rel)
      const exists = fs.existsSync(up)
      const hash = exists ? sha256(fs.readFileSync(up)) : null
      let verdict
      if (row.class === 'patch') verdict = !exists ? 'REVIEW' : hash === row.baselineSha256 ? 'OK' : 'CONFLICT'
      else if (row.class === 'fork') verdict = exists ? 'CONFLICT' : 'OK'
      else if (row.class === 'delete') verdict = !exists ? 'INFO' : hash === row.baselineSha256 ? 'OK' : 'REVIEW'
      else verdict = 'UNKNOWN'
      rows.push({ pkg, rel, class: row.class, verdict, baselineSha256: row.baselineSha256 ?? null, upstreamSha256: hash })
    }
  }
  // New upstream files not in old baseline: informational only
  const known = new Set(rows.map((r) => r.pkg + '/' + r.rel))
  const added = []
  if (fs.existsSync(upstream)) {
    for (const pkg of fs.readdirSync(upstream, { withFileTypes: true })) {
      if (!pkg.isDirectory()) continue
      const src = path.join(upstream, pkg.name, 'src')
      if (!fs.existsSync(src)) continue
      const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) { const rel = path.relative(path.join(upstream, pkg.name), p).split(path.sep).join('/'); if (!known.has(pkg.name + '/' + rel)) added.push(pkg.name + '/' + rel) } } }
      walk(src)
    }
  }
  const counts = {}
  for (const r of rows) counts[r.verdict] = (counts[r.verdict] || 0) + 1
  return { schema: 1, kind: 'dsh-client-upgrade', upstream, counts, rows, addedUpstreamFiles: added.length, conflicts: rows.filter((r) => r.verdict === 'CONFLICT' || r.verdict === 'REVIEW') }
}
function repoRootPath() { return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const upIdx = args.indexOf('--upstream')
  const repIdx = args.indexOf('--report')
  try {
    const report = classifyUpgrade({ repoRoot: repoRootPath(), upstreamDir: upIdx >= 0 ? args[upIdx + 1] : undefined })
    const out = repIdx >= 0 ? args[repIdx + 1] : path.join(repoRootPath(), '.build', 'dsh-client-upgrade-report.json')
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
    console.log(JSON.stringify({ kind: report.kind, counts: report.counts, addedUpstreamFiles: report.addedUpstreamFiles, report: out }, null, 2))
    if (report.conflicts.length) process.exit(1)
  } catch (error) { console.error(String(error.message || error)); process.exit(1) }
}
