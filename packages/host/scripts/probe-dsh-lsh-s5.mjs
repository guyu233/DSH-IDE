#!/usr/bin/env node
/** AO-17 P2 — S5 (LSH active) accounting probe: spawns the bundled JSON and CSS language servers through dshLshClient, then measures the child process working set. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
const m = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-lsh-s5-'))
const app = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../app').replace(/\\/g, '/')
const h = m.createDshLshHost({ resolveServer: (p) => /\.json$/i.test(p) ? { script: app + '/extensions/json-language-features/server/dist/node/jsonServerMain.js', languageId: 'json' } : /\.css$/i.test(p) ? { script: app + '/extensions/css-language-features/server/dist/node/cssServerMain.js', languageId: 'css' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxServers: 2 })
function measure() {
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-Command', `$p = ${process.pid}; Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $p } | Select-Object ProcessId, Name, WorkingSetSize | ConvertTo-Json -Compress`], { encoding: 'utf8', timeout: 30000 })
    if (!out.trim()) return { count: 0, wsBytes: 0 }
    const arr = JSON.parse(out.trim()); const list = (Array.isArray(arr) ? arr : [arr]).filter(x => /node|electron/i.test(x.Name || ''))
    return { count: list.length, wsBytes: list.reduce((a, x) => a + (x.WorkingSetSize || 0), 0) }
  } catch (e) { return { error: String(e).slice(0, 200) } }
}
const out = { before: measure() }
const j = await h.diagnostics(ws, 'a.json', '{oops}', 8000)
out.jsonDiag = { ok: j.ok, items: j.items ? j.items.length : 0 }; out.afterJson = measure()
const c = await h.diagnostics(ws, 'a.css', 'a { color: ; }', 8000)
out.cssDiag = { ok: c.ok, items: c.items ? c.items.length : 0 }; out.afterJsonCss = measure()
h.dispose()
await new Promise(r => setTimeout(r, 1200))
out.afterDispose = measure()
console.log(JSON.stringify(out))
fs.writeFileSync(path.join(os.tmpdir(), 'dsh-lsh-s5-' + process.pid + '.json'), JSON.stringify(out, null, 2)) // cwd-independent (quality runner)