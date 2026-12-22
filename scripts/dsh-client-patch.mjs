#!/usr/bin/env node
/**
 * dsh-client-patch.mjs — OV-5: show the DSH client overlay as unified diffs
 * against the pristine upstream tree.
 *
 * Usage:
 *   node scripts/dsh-client-patch.mjs [--pkg <pkg>] [--write <file>]
 * patch  = upstream vs overlay file; fork = /dev/null vs overlay; delete = upstream vs /dev/null.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function renderPatch({ repoRoot = repoRootPath() , pkg: filterPkg } = {}) {
  const upstream = path.join(repoRoot, '.build', 'dsh-upstream', 'packages', 'client')
  const registryPath = path.join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
  const overlay = path.join(repoRoot, 'dsh', 'ide-overlays', 'client')
  if (!fs.existsSync(upstream)) { throw new Error('dsh-client-patch: pristine upstream missing: ' + upstream + ' (run node scripts/fetch-dsh-upstream.mjs)') }
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'))
  const out = []
  const tmp = fs.mkdtempSync(path.join(repoRoot, '.build', 'patch-diff-'))
  try {
    for (const [pkg, entry] of Object.entries(registry.packages)) {
      if (filterPkg && pkg !== filterPkg) continue
      for (const [rel, row] of Object.entries(entry.files)) {
        const up = path.join(upstream, pkg, rel)
        const ov = path.join(overlay, pkg, rel)
        const label = 'dsh/client/' + pkg + '/' + rel
        let a = up, b = ov
        if (row.class === 'fork') a = '/dev/null'
        if (row.class === 'delete') b = '/dev/null'
        const args = ['git', 'diff', '--no-index', '--no-color', '--no-ext-diff', '--', a, b]
        let text = ''
        try { text = execFileSync(args[0], args.slice(1), { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) } catch (e) { text = e.stdout || '' }
        if (!text.trim()) continue
        out.push(text.replace(/^diff --git (.*)$/gm, 'diff --git a/' + label + ' b/' + label).replace(/^--- .*$/m, '--- a/' + label).replace(/^\+\+\+ .*$/m, '+++ b/' + label))
      }
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  return out.join('\n')
}
function repoRootPath() { return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const pkgIdx = args.indexOf('--pkg')
  const writeIdx = args.indexOf('--write')
  try {
    const text = renderPatch({ repoRoot: repoRootPath(), pkg: pkgIdx >= 0 ? args[pkgIdx + 1] : undefined })
    if (writeIdx >= 0) fs.writeFileSync(args[writeIdx + 1], text)
    else process.stdout.write(text)
    console.log('dsh-client-patch: ' + text.split('\n').filter((l) => l.startsWith('diff --git')).length + ' file(s)')
  } catch (error) { console.error(String(error.message || error)); process.exit(1) }
}
