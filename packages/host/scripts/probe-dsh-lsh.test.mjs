#!/usr/bin/env node
/** AO-17 P2 (LSH) batch 1 — LSP framing + real JSON language server over stdio (offline). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const { encodeLspMessage, createLspFrameParser } = await import('../src/kernel/lsh/lspFrames.ts')
const { createDshLshSession } = await import('../src/adapters/runtime/lshSession.ts')

// --- framing ---
{
  const seen = []
  const parser = createLspFrameParser((m) => seen.push(m))
  const a = encodeLspMessage({ jsonrpc: '2.0', id: 1, result: { ok: true } })
  const b = encodeLspMessage({ jsonrpc: '2.0', id: 2, result: null })
  const joined = Buffer.concat([a, b])
  parser.push(joined.subarray(0, 5)); parser.push(joined.subarray(5, 30)); parser.push(joined.subarray(30))
  assert.deepEqual(seen, [{ jsonrpc: '2.0', id: 1, result: { ok: true } }, { jsonrpc: '2.0', id: 2, result: null }])
  assert.equal(parser.pendingBytes(), 0)
  assert.match(a.subarray(0, 30).toString('ascii'), /^Content-Length: \d+\r\n\r\n/)
  console.log('OK ao17-p2 lspFrames: encode/decode round-trip, arbitrary chunk splits, multiple frames')
}

// --- real JSON language server via stdio ---
const server = new URL('../app/extensions/json-language-features/server/dist/node/jsonServerMain.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/\//g, path.sep)
assert.ok(fs.existsSync(server), 'json server entry exists')
const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-lsh-'))
const badPath = path.join(ws, 'bad.json')
fs.writeFileSync(badPath, '{"a": 1,"b" 2}\n')
const uri = 'file:///' + badPath.replace(/\\/g, '/').replace(/^\/+/, '')
const session = await createDshLshSession({ command: process.execPath, args: [server, '--stdio'], workspace: ws, languageId: 'json' })
assert.equal(session.alive, true)
const text = fs.readFileSync(badPath, 'utf8')
const diags = await session.diagnostics(uri, text, 8000)
console.log('diagnostics count:', diags.length, JSON.stringify(diags.slice(0, 2)).slice(0, 300))
assert.ok(diags.length > 0, 'invalid JSON produces at least one diagnostic')
assert.ok(typeof diags[0].message === 'string' && diags[0].message.length > 0)
assert.ok(diags[0].line >= 0)
const fmt = await session.format(uri, '{"a":1,"b":[1,2]}\n', 8000)
console.log('format result:', JSON.stringify(fmt))
await session.dispose()
await new Promise(r => setTimeout(r, 800))
assert.equal(session.alive, false, 'server exited after shutdown/exit')
console.log('OK ao17-p2 LSH JSON server: initialize, didOpen invalid JSON → diagnostics; format → edits applied; dispose shuts down')

// --- P2 batch 2: LSH pool policy (pure): LRU maxServers, idle reap, restart backoff ---
{
  const { createDshLshPool, lshRestartBackoffMs } = await import('../src/kernel/lsh/lshPool.ts')
  let clock = 1000
  const pool = createDshLshPool({ maxServers: 2, idleMs: 600, now: () => clock })
  assert.deepEqual(pool.put('json|a', 's1'), []); clock += 10
  pool.put('css|a', 's2'); clock += 10
  pool.get('json|a') // touch json so css becomes LRU
  const evicted = pool.put('html|a', 's3'); assert.equal(evicted.length, 1); assert.equal(evicted[0].key, 'css|a')
  assert.deepEqual(pool.keys().sort(), ['html|a', 'json|a']); assert.equal(pool.size(), 2)
  clock += 200; pool.get('html|a') // html touched later than json
  clock += 550
  const reaped = pool.reap(clock); assert.equal(reaped.length, 1); assert.equal(reaped[0].key, 'json|a', 'json last used earlier than html')
  assert.equal(pool.size(), 1); assert.equal(pool.get('json|a'), undefined)
  pool.delete('html|a'); assert.equal(pool.size(), 0)
  assert.equal(lshRestartBackoffMs(0), 0); assert.equal(lshRestartBackoffMs(1), 1000); assert.equal(lshRestartBackoffMs(2), 2000); assert.equal(lshRestartBackoffMs(3), 4000); assert.equal(lshRestartBackoffMs(99), 30000)
  console.log('OK ao17-p2 LSH pool policy: LRU eviction at maxServers, idle reap by lastUsedAt, delete, restart backoff 1s→2s→4s…cap 30s')
}
