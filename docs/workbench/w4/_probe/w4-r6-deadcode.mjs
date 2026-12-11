// W4-INSPECT-R6 §2: dead-code/string-key/config-driven sweep.
// Read-only; run with a unique isolated DSH_HOME.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const repo = process.argv[2] ?? 'D:/DSH-IDE'
const plugin = join(repo, 'dsh-ide-plugin')
const skip = new Set(['node_modules', 'dist', '.git'])
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.isFile()) out.push(p)
  }
  return out
}
const prodFiles = walk(plugin).filter(p => {
  const rel = relative(plugin, p).split(sep).join('/')
  return !rel.startsWith('scripts/') && /\.(mjs|js|cjs|ts|json|md|yml|yaml)$/.test(rel)
})
const symbols = ['isLive', 'snapshot', 'IDE_TOOL_NAMES']
const dead = ['ide_diagnostics', 'ide_buffers', 'ide_open_diff', 'ide_test_failures', 'ide_search_view', 'ide_terminal_tail', 'ide_scm_status', 'askShared', 'SHARED_TOOLS']
const read = p => readFileSync(p, 'utf8')
const hits = {}
for (const s of [...symbols, ...dead]) {
  hits[s] = prodFiles.filter(p => read(p).includes(s)).map(p => relative(plugin, p).split(sep).join('/'))
}
for (const s of symbols) console.log(`${s}\t${JSON.stringify(hits[s])}`)
for (const s of dead) console.log(`removed_${s}\t${hits[s].length}`)

// String-key and config-driven reference drill: look for names in JSON/YAML config values
// and dynamic bracket/string concatenation around deleted symbols.
const configFiles = prodFiles.filter(p => /\.(json|ya?ml)$/.test(p))
let configHits = []
for (const p of configFiles) {
  const text = read(p)
  for (const s of [...dead, 'scm_status']) if (text.includes(s)) configHits.push(`${relative(plugin, p)}:${s}`)
}
console.log(`config_or_string_hits\t${JSON.stringify(configHits)}`)
let dynamicRefs = []
for (const p of prodFiles) {
  const lines = read(p).split(/\r?\n/)
  lines.forEach((line, i) => {
    for (const s of symbols) {
      if ((line.includes(`['${s}']`) || line.includes(`["${s}"]`) || line.includes(`'${s}'`) || line.includes(`"${s}"`))
          && !line.trim().startsWith('*') && !line.trim().startsWith('//')) {
        dynamicRefs.push(`${relative(plugin, p)}:${i + 1}:${s}`)
      }
    }
  })
}
console.log(`string_literal_refs\t${JSON.stringify(dynamicRefs)}`)
const snapshotExport = prodFiles.filter(p => /agent[\\/]inbox\.mjs$/.test(p) && read(p).includes('function snapshot()'))
console.log(`snapshot_export_consumers\t${snapshotExport.length}\t${JSON.stringify(snapshotExport.map(p => relative(plugin, p).split(sep).join('/')))}`)
const inboxSrc = read(join(plugin, 'agent/inbox.mjs'))
const snapshotUses = (inboxSrc.match(/\bsnapshot\b/g) ?? []).length
console.log(`snapshot_inbox_occurrences\t${snapshotUses}`)
assert.deepEqual(hits.isLive, ['agent/inbox.mjs'])
assert.equal(snapshotExport.length, 1)
assert.equal(snapshotUses, 2, 'snapshot is exported and defined, with no internal call')
assert.deepEqual(hits.IDE_TOOL_NAMES, ['agent/tools.js'])
assert.equal(configHits.length, 0)
assert.equal(dynamicRefs.length, 0)
console.log('DSH_HOME\t' + process.env.DSH_HOME)
