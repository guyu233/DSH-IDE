// W4-INSPECT-B: worktree area fingerprints (same algorithm as W4-BASE §区域指纹).
// Run: node docs/workbench/w4/_probe/w4-ib-fingerprint.mjs D:\DSH-IDE
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.isFile()) out.push(p)
  }
  return out
}
function sha(buf) { return createHash('sha256').update(buf).digest('hex') }
function fingerprint(files) {
  const rows = files.map(p => {
    const rel = relative(pluginRoot, p).split(sep).join('/')
    return `${rel}\0${sha(readFileSync(p))}\n`
  }).sort()
  return rows.join('')
}
function digest(text) { return createHash('sha256').update(text).digest('hex') }

const AREAS = ['agent', 'catalog', 'launch', 'peer', 'shared', 'scripts']
const result = {}
for (const area of AREAS) {
  const dir = join(pluginRoot, area)
  const files = walk(dir).filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))
  const text = fingerprint(files)
  result[area] = { count: files.length, sha: digest(text) }
}
// root-files: files directly under dsh-ide-plugin/
const rootFiles = readdirSync(pluginRoot, { withFileTypes: true })
  .filter(e => e.isFile())
  .map(e => join(pluginRoot, e.name))
result['root-files'] = { count: rootFiles.length, sha: digest(fingerprint(rootFiles)) }
// combined seven-area
const allSeven = AREAS.flatMap(a => walk(join(pluginRoot, a)).filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))).concat(rootFiles)
result['dsh-ide-plugin(7)'] = { count: allSeven.length, sha: digest(fingerprint(allSeven)) }
console.log('AREA\tCOUNT\tSHA256')
for (const [k, v] of Object.entries(result)) console.log(`${k}\t${v.count}\t${v.sha}`)
// tgz
const distDir = join(pluginRoot, 'dist')
for (const f of readdirSync(distDir).filter(n => n.endsWith('.tgz'))) {
  const p = join(distDir, f)
  console.log(`tgz\t${f}\t${statSync(p).size}\t${sha(readFileSync(p))}`)
}
