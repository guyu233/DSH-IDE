// W4-INSPECT-R2 §8: area fingerprint recompute (W4-BASE aggregation algorithm).
// Algorithm: sort relative paths, concatenate "<rel>\0<sha256(content)>\n", sha256 the concatenation.
// Run: node docs/workbench/w4/_probe/w4-r2-fingerprint.mjs D:\DSH-IDE
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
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
function fingerprint(files, rootDir) {
  const rows = files.map(p => {
    const rel = relative(rootDir, p).split(sep).join('/')
    return `${rel}\0${sha(readFileSync(p))}\n`
  }).sort()
  return rows.join('')
}
function digest(text) { return createHash('sha256').update(text).digest('hex') }

const BASE = {
  agent: { count: 4, sha: '4c0ae23a088490286f9f3cc70b95e6fa22a7ba1ee2d09ff0fa62d1f264fefe24' },
  scripts: { count: 92, sha: '7e620ca63aed2d61d4bcbe2ea369c542f0c419127653553ad810f36a283f9767' },
  'root-files': { count: 6, sha: 'b919e41465b99eb71e08bbba535fa622ef216e11d0a66f1e16a3fd7d8bb9e3cc' },
}

const AREAS = ['agent', 'scripts']
const result = {}
for (const area of AREAS) {
  const dir = join(pluginRoot, area)
  const files = walk(dir).filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))
  result[area] = { count: files.length, sha: digest(fingerprint(files, pluginRoot)) }
}
// root-files: files directly under dsh-ide-plugin/
const rootFiles = readdirSync(pluginRoot, { withFileTypes: true })
  .filter(e => e.isFile())
  .map(e => join(pluginRoot, e.name))
result['root-files'] = { count: rootFiles.length, sha: digest(fingerprint(rootFiles, pluginRoot)) }

console.log('AREA\tCOUNT\tSHA256\tBASE_COUNT\tBASE_SHA\tCHANGED')
for (const area of ['agent', 'scripts', 'root-files']) {
  const v = result[area]
  const b = BASE[area]
  const changed = v.count !== b.count || v.sha !== b.sha
  console.log(`${area}\t${v.count}\t${v.sha}\t${b.count}\t${b.sha}\t${changed ? 'CHANGED' : 'UNCHANGED'}`)
}

// List actual file lists per area for change attribution.
for (const area of ['agent', 'scripts']) {
  const files = walk(join(pluginRoot, area)).filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))
  console.log(`FILES_${area}\t${files.map(p => relative(pluginRoot, p).split(sep).join('/')).sort().join('|')}`)
}
console.log(`FILES_root-files\t${rootFiles.map(p => relative(pluginRoot, p).split(sep).join('/')).sort().join('|')}`)
