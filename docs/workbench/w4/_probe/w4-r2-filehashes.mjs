// W4-INSPECT-R2 §8 supplement: per-file hash list for changed areas.
// Emits TSV relpath\sha256 for agent/scripts/root-files so the receipt can
// attribute changes against W4-BASE aggregate and W4-INSPECT-B intermediate.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist') continue
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.isFile()) out.push(p)
  }
  return out
}
const sha = buf => createHash('sha256').update(buf).digest('hex')

for (const area of ['agent', 'scripts']) {
  const files = walk(join(pluginRoot, area))
    .filter(p => !p.split(sep).includes('node_modules') && !p.split(sep).includes('dist'))
    .sort((a, b) => relative(pluginRoot, a).localeCompare(relative(pluginRoot, b)))
  for (const p of files) {
    console.log(`${relative(pluginRoot, p).split(sep).join('/')}\t${sha(readFileSync(p))}`)
  }
}
for (const e of readdirSync(pluginRoot, { withFileTypes: true }).filter(e => e.isFile())) {
  console.log(`${e.name}\t${sha(readFileSync(join(pluginRoot, e.name)))}`)
}
