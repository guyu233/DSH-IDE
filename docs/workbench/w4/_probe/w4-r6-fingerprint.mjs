// W4-INSPECT-R6 §8: recompute agent/scripts/root-files fingerprints (W4-BASE algorithm)
// and compare against R2/R3 values. No repository writes.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')
function sha(buf) { return createHash('sha256').update(buf).digest('hex') }
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.isFile()) out.push(p)
  }
  return out
}
function fingerprint(files) {
  return sha(files.map(p => {
    const rel = relative(pluginRoot, p).split(sep).join('/')
    return `${rel}\0${sha(readFileSync(p))}\n`
  }).sort().join(''))
}
const PREV = {
  agent: 'ccd0800e0e906a766101eb224ab583db8a3fd76295461f9b91a56eaae353a9c6',
  scripts: '850c976fdebac71f7b07b3cd6b3c844768b57f99209c89dc83ba87f10e042d84',
  'root-files': '1d6500080d0a0b40420de796f738c34a44bd273fb77dd6cca02aaf5139aedebd',
}
const scripts = walk(join(pluginRoot, 'scripts')).filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))
const agent = walk(join(pluginRoot, 'agent')).filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))
const rootFiles = readdirSync(pluginRoot, { withFileTypes: true }).filter(e => e.isFile()).map(e => join(pluginRoot, e.name))
const areas = { agent, scripts, 'root-files': rootFiles }
for (const [name, files] of Object.entries(areas)) {
  const hash = fingerprint(files)
  const prev = PREV[name]
  console.log(`${name}\t${files.length}\t${hash}\t${hash === prev ? 'UNCHANGED' : 'CHANGED'}`)
  console.log(`FILES_${name}\t${files.map(p => relative(pluginRoot, p).split(sep).join('/')).sort().join('|')}`)
}
console.log('DSH_HOME\t' + process.env.DSH_HOME)
