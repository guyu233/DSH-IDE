// W4-INSPECT-R6 §6: measured error paths through real registerIdeTools execute().
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'w4-r6-home-'))
const repo = 'D:/DSH-IDE'
const root = mkdtempSync(join(tmpdir(), 'w4-r6-errors-'))
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true })
const api = { defineTool: (def) => ({ ...def }) }
const { registerIdeTools } = await import(pathToFileURL(join(repo, 'dsh-ide-plugin/agent/tools.js')).href)
let tool
registerIdeTools({ register(def) { tool = def; return () => {} } }, null, api)
async function measure(label, args, exec) {
  const t0 = performance.now()
  const out = await tool.execute(args, exec)
  const ms = performance.now() - t0
  console.log(`${label}\t${ms.toFixed(3)}ms\t${JSON.stringify(out)}`)
  return { out, ms }
}

const missing = join(root, 'definitely-missing-dir')
await measure('missing_dir', { path: missing }, {})
const filePath = join(root, 'file.txt')
writeFileSync(filePath, 'x\n')
await measure('path_is_file', { path: filePath }, {})
const clean = join(root, 'clean')
mkdirSync(clean)
git(clean, 'init', '-q')
git(clean, 'config', 'user.email', 'r6@example.test')
git(clean, 'config', 'user.name', 'R6')
writeFileSync(join(clean, 'seed.txt'), 'seed\n')
git(clean, 'add', '.')
git(clean, 'commit', '-qm', 'seed')

const originalPath = process.env.PATH
const emptyBin = mkdtempSync(join(tmpdir(), 'w4-r6-emptybin-'))
process.env.PATH = emptyBin
await measure('git_not_on_path', { path: clean }, {})
process.env.PATH = originalPath

const big = join(root, 'big-repo')
mkdirSync(big)
git(big, 'init', '-q')
for (let i = 0; i < 150; i += 1) writeFileSync(join(big, `f${String(i).padStart(3, '0')}.txt`), `x${i}\n`)
const bigOut = await measure('large_repo_150_files', { path: big }, {})
assert.equal(bigOut.out.repositories[0].groups.find(g => g.label === 'Untracked').count, 150)

const ac = new AbortController()
ac.abort()
await measure('signal_aborted', { path: clean }, { signal: ac.signal })

const render = tool.output.render()
console.log(`render_chars\t${JSON.stringify(render).length}`)
console.log(`schema_chars\t${JSON.stringify(tool.output.schema).length}`)
console.log(`params_chars\t${JSON.stringify(tool.parameters).length}`)
console.log(`description_chars\t${tool.description.length}`)
console.log(`ds_home\t${process.env.DSH_HOME}`)
void spawnSync
