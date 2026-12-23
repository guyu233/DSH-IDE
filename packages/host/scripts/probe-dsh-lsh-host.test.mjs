#!/usr/bin/env node
/** AO-17 P2 batch 4 — IDE-main LSH host client drives the bundled JSON language server (offline). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const { createDshLshHost } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
const server = fileURLToPath(new URL('../app/extensions/json-language-features/server/dist/node/jsonServerMain.js', import.meta.url))
assert.ok(fs.existsSync(server), 'json server exists')
const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-lsh-host-'))
const host = createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
try {
  const d = await host.diagnostics(ws, 'bad.json', '{"a": 1,"b" 2}\n', 8000)
  assert.equal(d.ok, true, 'diagnostics ok')
  assert.ok(Array.isArray(d.items) && d.items.length > 0, 'invalid JSON yields diagnostics')
  assert.equal(d.items[0].severity, 'error'); assert.equal(d.items[0].startLine, 1); assert.match(d.items[0].message, /Colon expected/)
  const f = await host.format(ws, 'bad.json', '{"a":1,"b":[1,2]}\n', 8000)
  assert.equal(f.ok, true); assert.equal(typeof f.text, 'string'); assert.match(f.text, /\n  "a": 1/)
  const none = await host.diagnostics(ws, 'a.txt', 'hi', 1000)
  assert.equal(none.ok, false); assert.match(none.error, /no-language-service/)
  console.log('OK ao17-p2 LSH host client: real JSON language server via ELECTRON_RUN_AS_NODE — diagnostics (error severity, line 1, Colon expected) and format (2-space indent edits applied); non-json path → no-language-service')
} finally { host.dispose() }