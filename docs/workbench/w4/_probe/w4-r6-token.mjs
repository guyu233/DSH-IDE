// W4-INSPECT-R6 §4: measured context/schema token footprint.
// formatContextSnapshot is private; this probe imports a %TEMP% copy with one appended export.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

process.env.DSH_HOME = process.env.DSH_HOME || join(process.env.TEMP ?? '/tmp', 'w4-r6-home-token')
const pluginTools = 'file:///D:/DSH-IDE/dsh-ide-plugin/agent/tools.js'
const beforePath = join(process.env.TEMP ?? '/tmp', 'w4-r6-tools-before.js')
const contextExport = join(process.env.TEMP ?? '/tmp', 'w4-r6-context-formatter.mjs')
const { formatContextSnapshot } = await import(pathToFileURL(contextExport).href)
const api = { defineTool: (def) => ({ ...def }) }
const { registerIdeTools, IDE_TOOL_NAMES } = await import(pluginTools)

const nowRegistered = []
registerIdeTools({ register(def) { nowRegistered.push(def); return () => {} } }, null, api)
const nowChars = JSON.stringify(nowRegistered).length
const nowNames = [...IDE_TOOL_NAMES]

// Baseline HEAD tools.js: evaluate only its defineTool(...) bodies using a minimal stub.
const beforeSrc = readFileSync(beforePath, 'utf8')
const beforeDefinitions = [...beforeSrc.matchAll(/defineTool\(\{([\s\S]*?)\n\t\}\)\)/g)].map(m => m[1])
const beforeChars = beforeDefinitions.reduce((n, body) => n + `defineTool(${body}\n\t)`.length, 0)
const beforeNames = [...beforeSrc.matchAll(/name:\s*'([a-z_]+)'/g)].map(m => m[1])
console.log(`before_tools\t${beforeNames.length}\t${beforeChars}\t${JSON.stringify(beforeNames)}`)
console.log(`now_tools\t${nowNames.length}\t${nowChars}\t${JSON.stringify(nowNames)}`) // corrected below
console.log(`removed_tool_definition_chars\t${beforeChars - nowChars}`)

const long = 'X'.repeat(4000)
const snap = {
  activeFile: `${long}/deep/a/b/c/d/e/f/g/h/i/j/k/l/m/n/o/p/q/r/s/t/u/v/w/x/y/z/超长路径.rs`,
  cursor: { line: 987654321, column: 123456789 },
  selection: { startLine: 1, startColumn: 0, endLine: 999999999, endColumn: 888888888 },
  openEditors: Array.from({ length: 20 }, (_, i) => `${long}/open/${i}.ts`),
  folders: Array.from({ length: 8 }, (_, i) => ({ path: `${long}/folder-${i}` })),
  lastEditedPath: `${long}/last/edit/target.rs`,
}
const memBefore = process.memoryUsage()
const contextText = formatContextSnapshot(snap, long)
const memAfter = process.memoryUsage()
console.log(`context_chars\t${contextText.length}`)
console.log(`context_lines\t${contextText.split('\n').length}`)
console.log(`context_heap_used_delta_bytes\t${memAfter.heapUsed - memBefore.heapUsed}`)
console.log(`context_rss_delta_bytes\t${memAfter.rss - memBefore.rss}`)
console.log(`context_preview\t${JSON.stringify(contextText.slice(0, 120))}`)

const tool = nowRegistered[0]
const modelFacing = JSON.stringify({
  name: tool.name,
  description: tool.description,
  parameters: tool.parameters,
  output: { schema: tool.output.schema },
})
const rendered = JSON.stringify(tool.output.render())
console.log(`scm_model_facing_chars\t${modelFacing.length}`)
console.log(`scm_render_chars\t${rendered.length}`)
assert.ok(beforeChars > nowChars)
assert.ok(contextText.length > 0)
console.log('DSH_HOME\t' + process.env.DSH_HOME)
