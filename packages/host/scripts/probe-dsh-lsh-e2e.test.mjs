#!/usr/bin/env node
/** AO-17 P2 batch 7 — windowless diagnostics/format end-to-end (offline): Host inbox → IDE-main dispatcher (zero windows) → headless executor → real LSH (JSON) → inbox result. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInbox } from '../src/kernel/capability/inbox.ts'
const wb = new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/', import.meta.url).href
const { createDshCapabilityDispatcher } = await import(wb + 'dshCapabilityDispatcher.ts')
const { createDshHeadlessExecutor } = await import(wb + 'dshHeadlessCore.ts')
const { createDshLshHost } = await import(wb + 'dshLshClient.ts')

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-lsh-e2e-'))
fs.writeFileSync(path.join(ws, 'a.json'), '{"a": 1,"b" 2}\n')
fs.writeFileSync(path.join(ws, 'b.json'), '{"a":1,"b":[1,2]}')
fs.writeFileSync(path.join(ws, 'a.html'), '<div><span></div>\n')
const jsonServer = fileURLToPath(new URL('../app/extensions/json-language-features/server/dist/node/jsonServerMain.js', import.meta.url))
const lsh = createDshLshHost({ resolveServer: (p) => /\.json$/i.test(p) ? { script: jsonServer, languageId: 'json' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
const executor = createDshHeadlessExecutor({
  runGit: async () => ({ stdout: '', code: 0 }),
  lsh,
  files: { read: async (p) => { try { return await fsp.readFile(p, 'utf8') } catch { return null } }, write: async (p, t) => { try { await fsp.writeFile(p, t, 'utf8'); return { ok: true } } catch (e) { return { ok: false, error: String(e) } } } },
})
const inbox = createInbox()
let sends = 0
const dispatcher = createDshCapabilityDispatcher({ windows: () => [], send: () => { sends++ }, report: (r) => inbox.complete(r), headless: (job) => executor.execute({ id: job.id, capability: job.capability, args: job.args, target: job.target }), log: () => {} })
let running = true
const loop = (async () => { while (running) { const job = await inbox.take(150); if (job === null) continue; dispatcher.dispatch(job) } })()
try {
  // 1) diagnostics for invalid JSON reaches LSH and returns renderer-shaped items
  const diag = await inbox.ask('ide.diagnostics', { path: 'a.json' }, { timeoutMs: 15000, target: { workspace: ws } })
  assert.equal(diag.count, 1); assert.equal(diag.items.length, 1); assert.equal(diag.items[0].severity, 'error'); assert.match(diag.items[0].message, /Colon expected/); assert.equal(diag.items[0].source, 'json'); assert.equal(diag.source, 'lsh'); assert.equal(diag.path, 'a.json')
  // 2) format writes the formatted text back to disk
  const fmt = await inbox.ask('ide.format', { path: 'b.json' }, { timeoutMs: 15000, target: { workspace: ws } })
  assert.equal(fmt.formatted, true); assert.equal(fmt.path, 'b.json'); assert.equal(fmt.source, 'lsh')
  assert.match(fs.readFileSync(path.join(ws, 'b.json'), 'utf8'), /\n  "a": 1/)
  // 3) unmapped language → typed no-language-service (never pretends success)
  const htmlErr = await inbox.ask('ide.diagnostics', { path: 'a.html' }, { timeoutMs: 5000, target: { workspace: ws } }).then(() => null, (e) => e)
  assert.match(String(htmlErr && htmlErr.message), /no-language-service: no language server for a\.html/)
  // 4) windowless: nothing was sent to any window
  assert.equal(sends, 0)
  console.log('OK ao17-p2 LSH windowless e2e (offline): Host inbox → dispatcher (0 windows, lsh-fallback) → headless executor → real JSON LSH → diagnostics {count,items,source:lsh} and format writes file; html → typed no-language-service; no window touched')
} finally { running = false; inbox.dispose(); lsh.dispose() }