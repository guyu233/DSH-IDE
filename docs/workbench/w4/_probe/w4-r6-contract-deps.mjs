// W4-INSPECT-R6 §3/§5: contract drift and dependency/boundary static evidence.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const repo = process.argv[2] ?? 'D:/DSH-IDE'
const plugin = join(repo, 'dsh-ide-plugin')
const read = p => readFileSync(p, 'utf8')
const lines = p => read(p).split(/\r?\n/)
function show(label, p, predicate) {
  lines(p).forEach((line, i) => { if (predicate(line)) console.log(`${label}\t${i + 1}\t${line.trim()}`) })
}
const cap = join(repo, 'docs/DSH-IDE-给DSH补充能力.md')
show('CAP_L119', cap, l => l.includes('ide_scm_status') && l.includes('HOST-TOOL'))
show('CAP_L85', cap, l => l.includes('现状（实现债）') || l.includes('旧 IDE-only 符号待删'))
show('CAP_L82', cap, l => l.includes('get_changed_files'))

const layers = join(plugin, 'LAYERS.md')
show('LAYERS_NOW', layers, l => /registerIdeTools|tools\.js|child_process|spawn|L4/.test(l))
const tools = join(plugin, 'agent/tools.js')
show('TOOLS_NOW', tools, l => /^import |child_process|dsh-tools|Boundary|spawn|git/.test(l))
const attach = join(plugin, 'agent/attach.mjs')
show('ATTACH_NOW', attach, l => /spawn|register|tools|L4/.test(l))

const toolsSrc = read(tools)
assert.match(toolsSrc, /import \{ execFile \} from 'node:child_process'/)
assert.doesNotMatch(toolsSrc, /from ['"]@deepseek-ai\/dsh-tools['"]/)
assert.match(read(join(plugin, 'package.json')), /@deepseek-ai\/dsh-tools/)
console.log('DSH_HOME\t' + process.env.DSH_HOME)
