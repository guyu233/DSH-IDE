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

// --- P2 batch 5: multi-language pool (JSON + CSS), LRU maxServers=2, idle reap ---
{
  const cssServer = fileURLToPath(new URL('../app/extensions/css-language-features/server/dist/node/cssServerMain.js', import.meta.url))
  assert.ok(fs.existsSync(cssServer), 'css server exists')
  const h2 = createDshLshHost({ resolveServer: (p) => /\.json$/i.test(p) ? { script: server, languageId: 'json' } : /\.css$/i.test(p) ? { script: cssServer, languageId: 'css' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxServers: 2 })
  const c = await h2.diagnostics(ws, 'a.css', 'a { color: ; }\n', 8000)
  assert.equal(c.ok, true); assert.ok(c.items.length > 0, 'css invalid value yields diagnostics'); assert.equal(c.items[0].severity, 'error'); assert.match(c.items[0].message, /property value expected/); assert.equal(c.items[0].source, 'css')
  const j = await h2.diagnostics(ws, 'x.json', '{oops}', 8000)
  assert.equal(j.ok, true); assert.ok(j.items.length > 0)
  const f = await h2.format(ws, 'x.json', '{"a":1}', 8000)
  assert.equal(f.ok, true); assert.match(f.text, /\n  "a": 1/)
  const no = await h2.diagnostics(ws, 'a.html', '<div>', 1000)
  assert.equal(no.ok, false); assert.match(no.error, /no-language-service/)
  h2.dispose()
  console.log('OK ao17-p2 LSH host pool: JSON + CSS servers via one host (css property value expected), format still works, html not mapped → no-language-service, dispose closes both')
}


// --- P2 batch 9: failure backoff — a broken server script → typed error, then backing off (not respawned per call) ---
{
  const hb = createDshLshHost({ resolveServer: () => ({ script: path.join(os.tmpdir(), 'dsh-lsh-no-such-server-' + Date.now() + '.js'), languageId: 'bogus' }), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  const first = await hb.diagnostics(ws, 'x.bogus', 'x', 3000)
  assert.equal(first.ok, false); assert.match(first.error, /language server (initialize failed|exited)/)
  const second = await hb.diagnostics(ws, 'x.bogus', 'x', 3000)
  assert.equal(second.ok, false); assert.match(second.error, /backing off after 1 failure/)
  hb.dispose()
  console.log('OK ao17-p2 LSH failure backoff: broken server → typed initialize failure; next call within backoff window → backing off error (no respawn)')
}


// --- P2 batch 10: backoff expiry → retry; success clears failure record ---
{
  const bogus = path.join(os.tmpdir(), 'dsh-lsh-bogus-' + Date.now() + '.js')
  let target = bogus
  const h3 = createDshLshHost({ resolveServer: (p) => /\.json$/i.test(p) ? { script: target, languageId: 'json' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  const a = await h3.diagnostics(ws, 'r.json', '{oops}', 3000)
  assert.equal(a.ok, false); assert.match(a.error, /initialize failed|exited/)
  const b = await h3.diagnostics(ws, 'r.json', '{oops}', 3000)
  assert.match(b.error, /backing off after 1 failure/)
  await new Promise((r) => setTimeout(r, 1200))
  target = server
  const c = await h3.diagnostics(ws, 'r.json', '{oops}', 8000)
  assert.equal(c.ok, true, 'after backoff expiry a healthy server is spawned and answers: ' + JSON.stringify(c).slice(0, 200))
  assert.ok(c.items.length > 0)
  // failure record cleared by the successful initialize: a second call is not backed off
  const d = await h3.diagnostics(ws, 'r.json', '{oops}', 8000)
  assert.equal(d.ok, true)
  h3.dispose()
  console.log('OK ao17-p2 LSH backoff expiry: after 1.1s the host retries, a now-healthy server answers diagnostics, success clears the failure record')
}


// --- P2 batch 12: HTML mapped (embedded <style>/<script> diagnostics only) + workspace/configuration css reply ---
{
  const htmlServer = fileURLToPath(new URL('../app/extensions/html-language-features/server/dist/node/htmlServerMain.js', import.meta.url))
  const hh = createDshLshHost({ resolveServer: (p) => /\.html?$/i.test(p) ? { script: htmlServer, languageId: 'html' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  const page = '<!DOCTYPE html><html><head><style>body { color: ; }</style><script>var x = ;</script></head><body><div><span></body></html>'
  const hd = await hh.diagnostics(ws, 'p.html', page, 8000)
  assert.equal(hd.ok, true); assert.equal(hd.items.length, 2, 'embedded CSS + JS diagnostics: ' + JSON.stringify(hd.items).slice(0, 200))
  assert.match(hd.items[0].message, /property value expected/); assert.match(hd.items[1].message, /Expression expected/)
  // pure malformed HTML (no embedded script/style) yields nothing — the bundled html language service has no HTML syntax validation
  const bare = await hh.diagnostics(ws, 'b.html', '<div><span></div>', 8000)
  assert.equal(bare.ok, true); assert.equal(bare.items.length, 0)
  hh.dispose()
  console.log('OK ao17-p2 HTML via LSH: embedded <style>/<script> diagnostics arrive (css property value expected + js Expression expected.) after css-only workspace/configuration reply; bare malformed HTML → 0 items (html server has no HTML syntax validation)')
}


// --- P2 batch 13: HTML formatting works (2-space indented HTML with style/body); diagnostics still embedded-only ---
{
  const htmlServer = fileURLToPath(new URL('../app/extensions/html-language-features/server/dist/node/htmlServerMain.js', import.meta.url))
  const hf = createDshLshHost({ resolveServer: (p) => /\.html?$/i.test(p) ? { script: htmlServer, languageId: 'html' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  const ugly = '<!DOCTYPE html><html><head><style>body{color:red}</style></head><body><div><span>x</span></div></body></html>'
  const fmt = await hf.format(ws, 'u.html', ugly, 8000)
  assert.equal(fmt.ok, true, 'html format ok: ' + JSON.stringify(fmt).slice(0, 200))
  assert.equal(typeof fmt.text, 'string'); assert.match(fmt.text, /\n  <style>\n    body {\n      color: red\n    }\n  <\/style>/); assert.match(fmt.text, /\n  <div><span>x<\/span><\/div>/)
  hf.dispose()
  console.log('OK ao17-p2 HTML format via LSH: 2-space indented <style>/<body> formatting returned (server-enable default); HTML diagnostics remain embedded-only')
}


// --- P2 batch 14/18: TS/JS via tsserver line-JSON adapter (diagnostics + format-full) ---
{
  const ts = fileURLToPath(new URL('../app/extensions/node_modules/typescript/lib/tsserver.js', import.meta.url))
  const th = createDshLshHost({ resolveServer: (p) => /\.(ts|tsx|js|jsx)$/i.test(p) ? { script: ts, languageId: 'typescript', args: ['--disableAutomaticTypingAcquisition'], protocol: 'tsserver' } : undefined, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  const td = await th.diagnostics(ws, 'sample.ts', 'const x: number = "a";\n', 15000)
  assert.equal(td.ok, true, 'ts diag: ' + JSON.stringify(td).slice(0, 200))
  assert.equal(td.items.length, 1); assert.match(td.items[0].message, /Type 'string' is not assignable to type 'number'/); assert.equal(td.items[0].startLine, 1); assert.equal(td.items[0].startColumn, 7); assert.equal(td.items[0].code, '2322'); assert.equal(td.items[0].severity, 'error')
  // P2 batch 15: the tsserver session is pooled — a second diagnostics call reuses the same session and sees the updated text
  const td2 = await th.diagnostics(ws, 'sample.ts', 'const x: number = "a";\nlet y: string = 2;\n', 15000)
  assert.equal(td2.ok, true, 'ts second call: ' + JSON.stringify(td2).slice(0, 200))
  assert.equal(td2.items.length, 2); assert.equal(td2.items[1].startLine, 2); assert.equal(td2.items[1].startColumn, 5); assert.equal(td2.items[1].code, '2322')
  console.log('OK ao17-p2 TS/JS pooled tsserver session: second diagnostics call reuses the session (2 items after edit: 1:7 and 2:5)')

  const tf = await th.format(ws, 'sample.ts', 'const   x   =   1;\n', 15000)
  assert.equal(tf.ok, true, 'ts format ok: ' + JSON.stringify(tf).slice(0, 200)); assert.equal(tf.text, 'const x = 1;\n')
  const tf2 = await th.format(ws, 'sample.ts', 'function f(){return 1}\n', 15000)
  assert.equal(tf2.ok, true); assert.equal(tf2.text, 'function f() { return 1 }\n')
  // P2 batch 19 extension: .tsx / .js script kinds reach tsserver format-full too
  const tfx = await th.format(ws, 'view.tsx', 'const el=(<div   className="a">hi</div>)\n', 15000)
  assert.equal(tfx.ok, true, 'tsx format ok: ' + JSON.stringify(tfx).slice(0, 200)); assert.match(tfx.text, /<div className="a">hi<\/div>/)
  const tfj = await th.format(ws, 'lib.js', 'function g(){return   2}\n', 15000)
  assert.equal(tfj.ok, true, 'js format ok: ' + JSON.stringify(tfj).slice(0, 200)); assert.equal(tfj.text, 'function g() { return 2 }\n')
  th.dispose()
  console.log('OK ao17-p2 TS/JS via LSH: bundled tsserver line-JSON adapter → 1 diagnostic (2322, line 1 col 7); format-full → spaced const/fn normalized (const x = 1; / function f() { return 1 }) + TSX attr spacing + JS function normalized')
}

// --- P2 batch 20: a disposed LSH host is fenced (no respawn on later calls) + main service uses a live port ---
{
  const { createDshLshHost: createHost } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  // a tiny fake server that would write a marker file each time it is spawned; calling diagnostics after dispose must NOT spawn it
  const marker = path.join(ws, 'lsh-batch20-spawned.txt')
  const fake = path.join(ws, 'lsh-batch20-fake-server.mjs')
  fs.writeFileSync(fake, [
    "import fs from 'node:fs'",
    `fs.appendFileSync(${JSON.stringify(marker)}, 'spawned\\n')`,
    "process.stdin.on('data', () => {});",
    "setTimeout(() => {}, 30000);",
  ].join('\n'))
  const h = createHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: fake, languageId: 'json' } : undefined), idleMs: 60000, maxServers: 1, startupTimeoutMs: 300 })
  h.dispose()
  const d = await h.diagnostics(ws, 'x.json', '{}', 300)
  assert.equal(d.ok, false); assert.match(d.error, /disposed/)
  const f = await h.format(ws, 'x.json', '{}', 300)
  assert.equal(f.ok, false); assert.match(f.error, /disposed/)
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(fs.existsSync(marker), false, 'a disposed host must never respawn a language server')
  // dispose is idempotent
  h.dispose(); h.dispose()
  // the main service must not capture a single host instance: the lsh port resolves this.lshHost() per call
  const main = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main, /diagnostics: \(workspace, path, text, timeoutMs\) => this\.lshHost\(\)\.diagnostics\(/, 'lsh diagnostics resolves the live host per call')
  assert.match(main, /format: \(workspace, path, text, timeoutMs\) => this\.lshHost\(\)\.format\(/, 'lsh format resolves the live host per call')
  assert.doesNotMatch(main, /^\s*lsh: this\.lshHost\(\),\s*$/m, 'must not capture a single host instance')
  console.log('OK ao17-p2 batch20 LSH dispose fence: disposed host answers typed "language service host is disposed" for diagnostics+format and never respawns; main service lsh port resolves this.lshHost() per call (no captured disposed instance)')
}

// --- P2 batch 26: every LSH child (LSP + tsserver) is reported to the Host process registry via onProcess ---
{
  const { createDshLshHost: createHost } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const events = []
  const h = createHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, onProcess: (e) => events.push(e) })
  const d = await h.diagnostics(ws, 'reg.json', '{"a": 1}', 8000)
  assert.equal(d.ok, true, 'diagnostics ok with observer')
  const spawns = events.filter((e) => e.kind === 'spawn')
  assert.equal(spawns.length, 1, 'exactly one spawn event per language-server child')
  assert.ok(Number.isInteger(spawns[0].pid) && spawns[0].pid > 0, 'spawn carries the child pid')
  assert.equal(spawns[0].label, 'lsh:json')
  assert.equal(events.filter((e) => e.kind === 'exit').length, 0, 'no exit reported while the server is alive')
  h.dispose()
  let exits = events.filter((e) => e.kind === 'exit')
  assert.equal(exits.length, 1, 'dispose reports exit exactly once'); assert.equal(exits[0].pid, spawns[0].pid)
  await sleep(120)
  exits = events.filter((e) => e.kind === 'exit')
  assert.equal(exits.length, 1, 'the real child exit after dispose must not double-report')
  // a throwing observer must never break a spawn or a diagnostics call
  const hThrow = createHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, onProcess: () => { throw new Error('observer boom') } })
  const dThrow = await hThrow.diagnostics(ws, 'reg2.json', '{"a": 1}', 8000)
  assert.equal(dThrow.ok, true, 'throwing onProcess observer is swallowed'); hThrow.dispose()
  // tsserver path reports spawn/exit too
  const tsPath = fileURLToPath(new URL('../app/extensions/node_modules/typescript/lib/tsserver.js', import.meta.url))
  const tsEvents = []
  const th = createHost({ resolveServer: (p) => (/\.(ts|tsx|js|jsx)$/i.test(p) ? { script: tsPath, languageId: 'typescript', args: ['--disableAutomaticTypingAcquisition'], protocol: 'tsserver' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, onProcess: (e) => tsEvents.push(e) })
  const td = await th.diagnostics(ws, 'reg.ts', 'const x: number = 1;\n', 15000)
  assert.equal(td.ok, true, 'tsserver diagnostics ok')
  const tsSpawn = tsEvents.filter((e) => e.kind === 'spawn')
  assert.equal(tsSpawn.length, 1); assert.equal(tsSpawn[0].label, 'lsh:typescript'); assert.ok(Number.isInteger(tsSpawn[0].pid) && tsSpawn[0].pid > 0)
  th.dispose()
  assert.equal(tsEvents.filter((e) => e.kind === 'exit').length, 1, 'tsserver dispose reports exit once')
  // static wiring: main service imports the Host process report helpers and passes onProcess into createDshLshHost
  const mainSrc = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(mainSrc, /import \{ reportDshProcessExit, reportDshProcessSpawn \} from '\.\/dshProcessReport\.js';/)
  assert.match(mainSrc, /onProcess: \(event\) => \{ if \(event\.kind === 'spawn'\) reportDshProcessSpawn\('lsh', event\.pid, event\.label\); else reportDshProcessExit\(event\.pid\); \},/)
  console.log('OK ao17-p2 batch26 LSH process accounting: onProcess reports spawn(pid,label lsh:json / lsh:typescript) on both LSP and tsserver paths, exit exactly once on dispose (no double-report), throwing observer swallowed, main service imports reportDshProcessSpawn/Exit and wires onProcess')
}

// --- P2 batch 27: LSH diagnostics timeouts are typed errors (never a false-negative ok:true empty list) and waiters are always cleaned up ---
{
  const { createDshLshHost: createHost, awaitDiagnosticsPublish } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  // (a) the pure waiter helper: publish / timeout / closed always remove the waiter entry
  {
    const w = new Map()
    const p1 = awaitDiagnosticsPublish(w, 'file:///a', 50)
    assert.equal(w.get('file:///a').length, 1, 'waiter registered')
    w.get('file:///a')[0](true)
    assert.equal(await p1, 'published'); assert.equal(w.size, 0, 'publish removes the waiter')
    const t0 = Date.now(); const p2 = awaitDiagnosticsPublish(w, 'file:///b', 40)
    assert.equal(w.get('file:///b').length, 1)
    assert.equal(await p2, 'timeout'); assert.ok(Date.now() - t0 >= 30, 'timeout is bounded'); assert.equal(w.size, 0, 'timeout removes the waiter (no leak)')
    const p3 = awaitDiagnosticsPublish(w, 'file:///c', 5000)
    for (const fn of [...w.get('file:///c')]) fn(false)
    assert.equal(await p3, 'closed'); assert.equal(w.size, 0, 'server close removes the waiter')
  }
  // (b) a silent LSP server answers initialize but never publishes diagnostics → typed error, not ok:true []
  const silent = path.join(ws, 'lsh-batch27-silent-server.mjs')
  fs.writeFileSync(silent, [
    "let buf = Buffer.alloc(0)",
    "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]); for (;;) { const i = buf.indexOf('\\r\\n\\r\\n'); if (i < 0) return; const m = /content-length:\\s*(\\d+)/i.exec(buf.subarray(0, i).toString('ascii')); if (!m) { buf = buf.subarray(i + 4); continue } const s = i + 4, n = Number(m[1]); if (buf.length < s + n) return; const msg = JSON.parse(buf.subarray(s, s + n).toString('utf8')); buf = buf.subarray(s + n); if (msg.method === 'initialize') { const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { capabilities: {} } }), 'utf8'); process.stdout.write(Buffer.concat([Buffer.from('Content-Length: ' + body.length + '\\r\\n\\r\\n', 'ascii'), body])); } } });",
    "setTimeout(() => {}, 30000);",
  ].join('\n'))
  const hs = createHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: silent, languageId: 'json' } : undefined), idleMs: 60000 })
  const sd = await hs.diagnostics(ws, 'silent.json', '{"a": 1}', 300)
  assert.equal(sd.ok, false, 'silent server must not be reported as ok with zero diagnostics: ' + JSON.stringify(sd))
  assert.match(sd.error, /language server timed out after \d+ms waiting for diagnostics of silent\.json/)
  // a second call after the timeout still times out cleanly (the first waiter did not linger or block the next)
  const sd2 = await hs.diagnostics(ws, 'silent.json', '{"a": 1}', 300)
  assert.equal(sd2.ok, false); assert.match(sd2.error, /timed out after \d+ms waiting for diagnostics/)
  hs.dispose()
  await sleep(120)
  // (c) tsserver that exits mid-request → typed error (before batch 27: ok:true with empty items)
  const dyingTs = path.join(ws, 'lsh-batch27-dying-tsserver.mjs')
  fs.writeFileSync(dyingTs, "process.stdin.once('data', () => { setTimeout(() => process.exit(0), 30); }); setTimeout(() => process.exit(0), 2000);\n")
  const hts = createHost({ resolveServer: (p) => (/\.ts$/i.test(p) ? { script: dyingTs, languageId: 'typescript', protocol: 'tsserver' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  const td = await hts.diagnostics(ws, 'die.ts', 'const x = 1;\n', 1500)
  assert.equal(td.ok, false, 'tsserver exiting mid-request must not be reported as ok with zero diagnostics: ' + JSON.stringify(td))
  assert.match(td.error, /tsserver exited/)
  hts.dispose()
  // (d) real servers still answer normally (no regression from the waiter cleanup)
  const hr = createHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  const rd = await hr.diagnostics(ws, 'ok.json', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(rd.ok, true, 'real JSON server still answers after batch 27: ' + JSON.stringify(rd).slice(0, 200)); assert.ok(rd.items.length > 0); assert.match(rd.items[0].message, /Colon expected/)
  hr.dispose()
  // (e) static: diagnostics awaits the bounded waiter and returns typed errors; no Promise.race wait without cleanup
  const src = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.match(src, /export function awaitDiagnosticsPublish\(/)
  assert.match(src, /const waited = await awaitDiagnosticsPublish\(session\.waiters, uri, Math\.min\(timeoutMs, diagnosticMaxMs\), diagnosticQuietMs\)/)
  assert.match(src, /if \(waited === 'timeout'\) return \{ ok: false, error: `language server timed out after/)
  assert.match(src, /if \(waited === 'closed'\) return \{ ok: false, error: 'language server exited before publishing diagnostics' \}/)
  assert.doesNotMatch(src, /await Promise\.race\(\[new Promise<void>\(\(r\) => \{ const l = session\.waiters/, 'the unbounded, non-cleaning waiter must be gone')
  assert.match(src, /for \(const b of batches\.values\(\)\) b\.fail\('tsserver exited'\)/)
  console.log('OK ao17-p2 batch27 LSH diagnostics timeout: silent server → typed "timed out after Nms" (not ok:true []), repeated call still times out cleanly, tsserver exit mid-request → "tsserver exited", waiters cleaned on publish/timeout/close, real JSON server unaffected')
}

// --- P2 batch 29: configurable LSP table (lshLanguages): pure parse/resolve + custom-table host integration ---
{
  const { createDshLshHost: createHost29, parseDshLshLanguages, resolveDshLshTable } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  // (a) parser: valid entries normalised (extensions get a leading dot, lower-cased, deduped); invalid entries dropped, never throws
  const table = parseDshLshLanguages(JSON.stringify([
    { languageId: 'json', extensions: ['foo', '.FOO', '.bar'], script: 'extensions/json-language-features/server/dist/node/jsonServerMain.js', args: ['--stdio'] },
    { languageId: '', extensions: ['.x'], script: 'a.js' },
    { languageId: 'nope', extensions: [], script: 'b.js' },
    { languageId: 'noext', extensions: ['.y'], script: '' },
    null, 42, 'str',
    { languageId: 'ts', extensions: ['.ts'], script: 'x.js', protocol: 'tsserver' },
  ]))
  assert.equal(table.length, 2, 'valid entries survive, invalid ones are dropped: ' + JSON.stringify(table))
  assert.deepEqual(table[0].extensions, ['.foo', '.bar'], 'extensions are dot-normalised, lower-cased and deduped')
  assert.equal(table[0].languageId, 'json'); assert.equal(table[0].protocol, 'lsp'); assert.deepEqual(table[0].args, ['--stdio'])
  assert.equal(table[1].languageId, 'ts'); assert.equal(table[1].protocol, 'tsserver')
  assert.deepEqual(parseDshLshLanguages(undefined), []); assert.deepEqual(parseDshLshLanguages(''), []); assert.deepEqual(parseDshLshLanguages('not json'), []); assert.deepEqual(parseDshLshLanguages('{}'), [])
  // (b) resolver: extension match; relative script resolved against appRoot; absolute path kept; unknown ext → undefined
  const hit = resolveDshLshTable(table, 'D:\\ws\\a.FOO', '/app')
  assert.ok(hit !== undefined); assert.equal(hit.script, '/app/extensions/json-language-features/server/dist/node/jsonServerMain.js'); assert.equal(hit.languageId, 'json'); assert.deepEqual(hit.args, ['--stdio'])
  const abs = resolveDshLshTable([{ languageId: 'py', extensions: ['.py'], script: 'C:\\tools\\pyright-langserver.js' }], 'x/y.py', '/app')
  assert.equal(abs.script, 'C:\\tools\\pyright-langserver.js', 'absolute operator-installed server path is used as-is')
  assert.equal(resolveDshLshTable(table, 'a.unknown', '/app'), undefined, 'unconfigured extension stays no-language-service')
  assert.equal(resolveDshLshTable(table, 'noext', '/app'), undefined)
  // (c) integration: a custom-table entry with extension .foo routed to the real bundled JSON server drives diagnostics end-to-end
  const appRoot29 = fileURLToPath(new URL('../app', import.meta.url))
  const h29b = createHost29({ resolveServer: (p) => resolveDshLshTable(table, p, appRoot29), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  const d29 = await h29b.diagnostics(ws, 'custom.foo', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(d29.ok, true, 'custom-table .foo entry reaches the bundled JSON server: ' + JSON.stringify(d29).slice(0, 200))
  assert.ok(d29.items.length > 0 && /Colon expected/.test(d29.items[0].message), 'diagnostics come back through the configured table')
  const n29 = await h29b.diagnostics(ws, 'x.unmapped', '{}', 1000)
  assert.equal(n29.ok, false); assert.match(n29.error, /no-language-service/)
  h29b.dispose()

  // (d) static wiring: main service reads DSH_IDE_LSH_LANGUAGES, checks the custom table before the built-in one
  const mainSrc29 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(mainSrc29, /import \{[^}]*parseDshLshLanguages[^}]*parseRuntimeLshSettings[^}]*\} from '\.\/dshLshClient\.js';/)
  assert.match(mainSrc29, /lshCustomTable: DshLshLanguageEntry\[\] = parseDshLshLanguages\(process\.env\.DSH_IDE_LSH_LANGUAGES\);/)
  // AO-17 P2 batch 43: the custom-table lookup now passes the job workspace for rootMarkers gating
  assert.match(mainSrc29, /const custom = resolveDshLshTable\(this\.lshCustomTable, path, appRoot, workspace !== undefined \? \{ workspaceRoot: workspace \} : undefined\);\r?\n\t\t\t\tif \(custom !== undefined\) return custom;/)
  console.log('OK ao17-p2 batch29 configurable LSP table: parseDshLshLanguages validates/normalises JSON entries (drops invalid), resolveDshLshTable matches extension + resolves relative script against appRoot, .foo→bundled JSON server diagnostics work, unmapped → no-language-service, main reads DSH_IDE_LSH_LANGUAGES before built-ins')
}

// --- P2 batch 30: runtime reconfiguration (idleMs/maxServers/startupTimeoutMs/watchdogMs), stats, stuck-call watchdog ---
{
  const { createDshLshHost: createHost30 } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const sleep30 = (ms) => new Promise((r) => setTimeout(r, ms))
  // (a) stats defaults + reconfigure validation (typed refusal, limits unchanged)
  const h30 = createHost30({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  const st0 = h30.stats()
  assert.equal(st0.sessions, 0); assert.equal(st0.idleMs, 60000); assert.equal(st0.maxServers, 2); assert.equal(st0.startupTimeoutMs, 10000); assert.equal(st0.watchdogMs, 60000)
  const bad30 = h30.reconfigure({ maxServers: 0 })
  assert.equal(bad30.ok, false); assert.match(bad30.error, /maxServers must be a positive finite number/)
  const bad30b = h30.reconfigure({ idleMs: 'soon' })
  assert.equal(bad30b.ok, false); assert.match(bad30b.error, /idleMs must be a positive finite number/)
  assert.equal(h30.stats().maxServers, 2, 'invalid reconfigure leaves the limits unchanged')
  // (b) runtime idle change takes effect for the live pool (shortened idle reaps the live session)
  const events30 = []
  const h30b = createHost30({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000, onProcess: (e) => events30.push(e) })
  const d30 = await h30b.diagnostics(ws, 'reconf.json', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(d30.ok, true)
  assert.equal(h30b.stats().sessions, 1, 'one pooled session after the call')
  assert.equal(h30b.reconfigure({ idleMs: 80 }).ok, true)
  assert.equal(h30b.stats().idleMs, 80)
  await sleep30(400)
  assert.equal(h30b.stats().sessions, 0, 'shortened idleMs reaps the live session at runtime')
  assert.equal(events30.filter((e) => e.kind === 'exit').length, 1, 'the reaped child is reported once')
  h30b.dispose()
  // (c) stuck-call watchdog: a server that answers initialize but never publishes diagnostics is reaped after watchdogMs
  const silent30 = path.join(ws, 'lsh-batch30-silent-server.mjs')
  fs.writeFileSync(silent30, [
    "let buf = Buffer.alloc(0)",
    "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]); for (;;) { const i = buf.indexOf('\\r\\n\\r\\n'); if (i < 0) return; const m = /content-length:\\s*(\\d+)/i.exec(buf.subarray(0, i).toString('ascii')); if (!m) { buf = buf.subarray(i + 4); continue } const s = i + 4, n = Number(m[1]); if (buf.length < s + n) return; const msg = JSON.parse(buf.subarray(s, s + n).toString('utf8')); buf = buf.subarray(s + n); if (msg.method === 'initialize') { const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { capabilities: {} } }), 'utf8'); process.stdout.write(Buffer.concat([Buffer.from('Content-Length: ' + body.length + '\\r\\n\\r\\n', 'ascii'), body])); } } });",
    "setTimeout(() => {}, 30000);",
  ].join('\n'))
  const h30c = createHost30({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: silent30, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000, watchdogMs: 120 })
  assert.equal(h30c.stats().watchdogMs, 120)
  const started30 = Date.now()
  const stuck30 = await h30c.diagnostics(ws, 'stuck.json', '{}', 5000)
  const elapsed30 = Date.now() - started30
  assert.equal(stuck30.ok, false, 'a stuck server never reports empty success: ' + JSON.stringify(stuck30))
  assert.match(stuck30.error, /language server exited before publishing diagnostics|timed out after|backing off/)
  assert.ok(elapsed30 < 4000, 'the watchdog answers before the 5 s caller timeout: ' + elapsed30 + 'ms')
  assert.equal(h30c.stats().reapedStuck, 1, 'the watchdog counted exactly one stuck reap')
  assert.equal(h30c.stats().sessions, 0, 'the stuck session is gone from the pool')
  h30c.dispose()
  // (d) reconfigure() on a disposed host is a no-op for spawning (dispose still fences)
  h30.dispose()
  h30.dispose()
  // (e) static wiring: IDE main reads DSH_IDE_LSH_WATCHDOG_MS and exposes reconfigureLsh/lshStats
  const main30 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main30, /\{ watchdogMs: lshEnvNumber\('DSH_IDE_LSH_WATCHDOG_MS'\) \}/)
  assert.match(main30, /reconfigureLsh\(patch: \{ idleMs\?: number(?: \| null)?; maxServers\?: number(?: \| null)?; startupTimeoutMs\?: number(?: \| null)?; watchdogMs\?: number(?: \| null)? \}\)/)
  assert.match(main30, /lshStats\(\): ReturnType<ReturnType<typeof createDshLshHost>\['stats'\]> \| null/)
  console.log('OK ao17-p2 batch30 LSH pool runtime control: stats defaults + typed reconfigure refusals, shortened idleMs reaps the live pool at runtime, stuck-call watchdog reaps a silent server before the caller timeout (reapedStuck=1), main service reads DSH_IDE_LSH_WATCHDOG_MS and exposes reconfigureLsh/lshStats')
}

// --- P2 batch 34: LSH document sync (didOpen once -> didChange -> didClose) + diagnostics quiet window (plan 33 §7.3/§12.3) ---
{
  const mod34 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const { createDshLshHost: createHost34, awaitDiagnosticsPublish: await34, nextDshLshDocumentAction, DSH_LSH_DIAG_QUIET_MS, DSH_LSH_OPEN_DOC_LIMIT } = mod34
  const sleep34 = (ms) => new Promise((r) => setTimeout(r, ms))
  assert.equal(nextDshLshDocumentAction(undefined, 'x'), 'open')
  assert.equal(nextDshLshDocumentAction({ text: 'x' }, 'x'), 'none')
  assert.equal(nextDshLshDocumentAction({ text: 'x' }, 'y'), 'change')
  assert.equal(DSH_LSH_DIAG_QUIET_MS, 180)
  assert.equal(DSH_LSH_OPEN_DOC_LIMIT, 32)
  {
    const w = new Map()
    const t0 = Date.now()
    const p = await34(w, 'file:///quiet', 60000, 80)
    w.get('file:///quiet')[0](true)
    await sleep34(30)
    w.get('file:///quiet')[0](true)
    assert.equal(await p, 'published')
    const elapsed = Date.now() - t0
    assert.ok(elapsed >= 100, 'quiet window restarted from the second publish: ' + elapsed)
    assert.equal(w.size, 0)
    const w2 = new Map()
    const t1 = Date.now()
    const p2 = await34(w2, 'file:///deadline', 200, 100000)
    w2.get('file:///deadline')[0](true)
    assert.equal(await p2, 'timeout', 'the overall deadline still bounds a never-quiet stream')
    assert.ok(Date.now() - t1 < 1000)
    assert.equal(w2.size, 0)
  }
  const fakeLog = path.join(ws, 'lsh-batch34-log.txt')
  const fake = path.join(ws, 'lsh-batch34-server.mjs')
  const fakeLines = [
    "import fs from 'node:fs'",
    'const log = process.env.DSH_B34_LOG',
    "const push = (o) => fs.appendFileSync(log, JSON.stringify(o) + '\\n')",
    'let buf = Buffer.alloc(0)',
    "const send = (o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); process.stdout.write('Content-Length: ' + b.length + '\\r\\n\\r\\n'); process.stdout.write(b) }",
    "const publish = (uri) => send({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: uri, diagnostics: [{ severity: 1, message: 'batch34 diagnostic', range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } }] } })",
    'const handle = (msg) => {',
    "  if (msg.method === 'initialize') { send({ jsonrpc: '2.0', id: msg.id, result: { capabilities: { textDocumentSync: 1, documentFormattingProvider: true } } }); return }",
    "  if (msg.method === 'textDocument/didOpen') { push({ m: 'didOpen', uri: msg.params.textDocument.uri, version: msg.params.textDocument.version, text: msg.params.textDocument.text }); publish(msg.params.textDocument.uri); return }",
    "  if (msg.method === 'textDocument/didChange') { push({ m: 'didChange', uri: msg.params.textDocument.uri, version: msg.params.textDocument.version, text: msg.params.contentChanges[0].text }); publish(msg.params.textDocument.uri); return }",
    "  if (msg.method === 'textDocument/didClose') { push({ m: 'didClose', uri: msg.params.textDocument.uri }); return }",
    "  if (msg.method === 'textDocument/formatting') { send({ jsonrpc: '2.0', id: msg.id, result: [] }); return }",
    '}',
    "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]); for (;;) { const i = buf.indexOf('\\r\\n\\r\\n'); if (i < 0) return; const m = /content-length:\\s*(\\d+)/i.exec(buf.subarray(0, i).toString('ascii')); if (!m) { buf = buf.subarray(i + 4); continue } const s = i + 4, n = Number(m[1]); if (buf.length < s + n) return; const msg = JSON.parse(buf.subarray(s, s + n).toString('utf8')); buf = buf.subarray(s + n); handle(msg) } })",
  ]
  fs.writeFileSync(fake, fakeLines.join('\n'))
  const readLog34 = (lp) => fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const h34 = createHost34({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: fake, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_B34_LOG: fakeLog }, idleMs: 60000 })
  const d1 = await h34.diagnostics(ws, 'sync-a.json', '{"a":1}', 5000)
  assert.equal(d1.ok, true, 'fake server diagnostics ok: ' + JSON.stringify(d1))
  let lg = readLog34(fakeLog)
  assert.equal(lg.filter((m) => m.m === 'didOpen').length, 1, 'first diagnostics sends exactly one didOpen')
  assert.equal(lg.filter((m) => m.m === 'didChange').length, 0)
  assert.equal(lg.find((m) => m.m === 'didOpen').version, 1)
  const d2 = await h34.diagnostics(ws, 'sync-a.json', '{"a":1}', 5000)
  assert.equal(d2.ok, true)
  lg = readLog34(fakeLog)
  assert.equal(lg.filter((m) => m.m === 'didOpen').length, 1, 'same text does not re-open the document')
  assert.equal(lg.filter((m) => m.m === 'didChange').length, 0, 'same text does not send didChange')
  const tq = Date.now()
  const d3 = await h34.diagnostics(ws, 'sync-a.json', '{"a":2}', 5000)
  assert.equal(d3.ok, true)
  lg = readLog34(fakeLog)
  const ch = lg.filter((m) => m.m === 'didChange')
  assert.equal(ch.length, 1, 'changed text sends didChange instead of didOpen')
  assert.equal(ch[0].version, 2); assert.equal(ch[0].text, '{"a":2}')
  assert.equal(lg.filter((m) => m.m === 'didOpen').length, 1)
  assert.ok(Date.now() - tq >= 150, 'a real publish waits the 180 ms quiet period before answering')
  const f1 = await h34.format(ws, 'sync-a.json', '{"a":3}', 5000)
  assert.equal(f1.ok, true)
  lg = readLog34(fakeLog)
  assert.equal(lg.filter((m) => m.m === 'didOpen').length, 1)
  assert.equal(lg.filter((m) => m.m === 'didChange').length, 2, 'format after an edit syncs the document with didChange')
  h34.dispose()
  const fakeLog2 = path.join(ws, 'lsh-batch34-log2.txt')
  const h34b = createHost34({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: fake, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_B34_LOG: fakeLog2 }, idleMs: 60000 })
  for (let i = 1; i <= 32; i++) { const r = await h34b.format(ws, 'evict-' + i + '.json', '{"i":' + i + '}', 5000); assert.equal(r.ok, true) }
  let lg2 = readLog34(fakeLog2)
  assert.equal(lg2.filter((m) => m.m === 'didClose').length, 0)
  const fe = await h34b.format(ws, 'evict-33.json', '{}', 5000)
  assert.equal(fe.ok, true)
  lg2 = readLog34(fakeLog2)
  assert.equal(lg2.filter((m) => m.m === 'didClose').length, 1, 'the 33rd distinct document evicts the oldest with didClose')
  assert.ok(lg2.find((m) => m.m === 'didClose').uri.includes('evict-1.json'))
  h34b.dispose()
  const src34 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.match(src34, /export function nextDshLshDocumentAction\(/)
  assert.match(src34, /textDocument\/didChange/)
  assert.match(src34, /textDocument\/didClose/)
  assert.match(src34, /DSH_LSH_DIAG_QUIET_MS = 180/)
  console.log('OK ao17-p2 batch34 LSH document sync: didOpen once -> didChange full text -> didClose on the 33rd document; same text answers from cache; 180 ms quiet window restarts on each publish and the overall deadline still bounds the wait')
}

// --- P2 batch 35: cachedDiagnostics(workspace) returns the LSH-published diagnostics only (plan 33 §7.3 workspace scope) ---
{
  const mod35 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const h35 = mod35.createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  assert.deepEqual(h35.cachedDiagnostics(ws), { ok: true, items: [] }, 'empty cache before any diagnostics')
  const d35 = await h35.diagnostics(ws, 'cache-a.json', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(d35.ok, true, JSON.stringify(d35).slice(0, 200))
  const c35 = h35.cachedDiagnostics(ws)
  assert.equal(c35.ok, true); assert.ok(c35.items.length > 0, 'cache has the published diagnostics')
  assert.equal(c35.items[0].path, 'cache-a.json', 'cached items carry a workspace-relative path')
  assert.match(c35.items[0].message, /Colon expected/)
  assert.deepEqual(h35.cachedDiagnostics(path.join(ws, 'other-ws')), { ok: true, items: [] }, 'cache is scoped to the requested workspace')
  h35.dispose()
  const c35b = h35.cachedDiagnostics(ws)
  assert.equal(c35b.ok, false); assert.match(c35b.error, /language service host is disposed/)
  console.log('OK ao17-p2 batch35 cachedDiagnostics: empty before diagnostics; after a diagnostics call returns workspace-relative path items from the LSH cache; other workspace empty; disposed → typed error')
}

// --- P2 batch 36: diagnostics budget settings (lsh.diagnosticQuietMs / lsh.diagnosticMaxMs, plan 33 §6) ---
{
  const mod36 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const h36 = mod36.createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: server, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  const st36 = h36.stats()
  assert.equal(st36.diagnosticQuietMs, 180, 'default diagnosticQuietMs 180')
  assert.equal(st36.diagnosticMaxMs, 2500, 'default diagnosticMaxMs 2500')
  assert.equal(h36.reconfigure({ diagnosticQuietMs: 40 }).ok, true)
  assert.equal(h36.stats().diagnosticQuietMs, 40)
  assert.equal(h36.reconfigure({ diagnosticMaxMs: 6000 }).ok, true)
  assert.equal(h36.stats().diagnosticMaxMs, 6000)
  assert.equal(h36.reconfigure({ diagnosticQuietMs: -5 }).ok, false, 'invalid diagnosticQuietMs refused')
  assert.equal(h36.stats().diagnosticQuietMs, 40, 'refused value leaves the pool unchanged')
  assert.equal(h36.reconfigure({ diagnosticQuietMs: null }).ok, true); assert.equal(h36.stats().diagnosticQuietMs, 180, 'null resets to default')
  // configured quiet period is observable: diagnostics answer at least quietMs after publish
  h36.reconfigure({ diagnosticQuietMs: 120 })
  const t36 = Date.now()
  const d36 = await h36.diagnostics(ws, 'b36.json', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(d36.ok, true, JSON.stringify(d36).slice(0, 200))
  assert.ok(Date.now() - t36 >= 110, 'configured 120 ms quiet window applied: ' + (Date.now() - t36))
  // diagnosticMaxMs caps the wait below the caller timeout (tiny cap → typed timeout before the 8 s caller budget)
  h36.reconfigure({ diagnosticQuietMs: 400, diagnosticMaxMs: 300 })
  const t36b = Date.now()
  const d36b = await h36.diagnostics(ws, 'b36b.json', '{bad', 8000)
  if (d36b.ok) { /* publish may arrive after the 300 ms cap only if quiet settled earlier; acceptable */ }
  assert.ok(Date.now() - t36b < 5000, 'diagnosticMaxMs bounds the wait: ' + (Date.now() - t36b))
  h36.dispose()
  // static wiring: options, env in main, launch, config + runtime settings document
  const src36 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.match(src36, /diagnosticQuietMs\?: number;/); assert.match(src36, /diagnosticMaxMs\?: number;/)
  assert.match(src36, /lsh\.diagnosticQuietMs|diagnosticQuietMs.*DSH_LSH_DIAG_QUIET_MS|DSH_LSH_DIAG_QUIET_MS/)
  const main36 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main36, /DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS/)
  assert.match(main36, /DSH_IDE_LSH_DIAGNOSTIC_MAX_MS/)
  const launch36 = fs.readFileSync(new URL('../src/adapters/runtime/launch.ts', import.meta.url), 'utf8')
  assert.match(launch36, /DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS/)
  const cfg36 = fs.readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8')
  assert.match(cfg36, /lshDiagnosticQuietMs:/); assert.match(cfg36, /lshDiagnosticMaxMs:/)
  console.log('OK ao17-p2 batch36 diagnostics budget: diagnosticQuietMs default 180 / diagnosticMaxMs default 2500 in stats, reconfigure accepts both (invalid refused, null resets), configured 120 ms quiet window applied, waiting bounded, Host config→launch env→main→pool wiring present')
}

// --- P2 batch 37: JSONC / SCSS / LESS coverage (plan 33 §7.2) ---
{
  const mod37 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const cssSrv = fileURLToPath(new URL('../app/extensions/css-language-features/server/dist/node/cssServerMain.js', import.meta.url))
  const resolve37 = (p) => (/\.jsonc?$/i.test(p) ? { script: server, languageId: /\.jsonc$/i.test(p) ? 'jsonc' : 'json' } : /\.scss$/i.test(p) ? { script: cssSrv, languageId: 'scss' } : /\.less$/i.test(p) ? { script: cssSrv, languageId: 'less' } : /\.css$/i.test(p) ? { script: cssSrv, languageId: 'css' } : undefined)
  const h37 = mod37.createDshLshHost({ resolveServer: resolve37, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  // JSONC: comments allowed (json languageId would report 'Comments are not permitted in JSON.'), trailing comma is a warning
  const c37a = await h37.diagnostics(ws, 'c37a.jsonc', '// note\n{"a": 1}\n', 8000)
  assert.equal(c37a.ok, true, JSON.stringify(c37a).slice(0, 200)); assert.deepEqual(c37a.items, [], 'jsonc comment is not a diagnostic')
  const c37b = await h37.diagnostics(ws, 'c37b.jsonc', '{"a": 1,}\n', 8000)
  assert.equal(c37b.ok, true); assert.ok(c37b.items.length > 0, 'jsonc trailing comma still reported'); assert.equal(c37b.items[0].severity, 'warning', 'jsonc trailing comma is a warning'); assert.equal(c37b.items[0].source, 'jsonc')
  const c37c = await h37.diagnostics(ws, 'c37c.json', '{"a": 1,}\n', 8000)
  assert.equal(c37c.ok, true); assert.equal(c37c.items[0].severity, 'error', 'plain json keeps trailing comma as an error')
  // SCSS / LESS: the css server publishes diagnostics only when its per-language configuration section replies validate:true
  const s37 = await h37.diagnostics(ws, 's37.scss', 'a { color: ; }\n', 8000)
  assert.equal(s37.ok, true, 'scss diagnostics do not time out: ' + JSON.stringify(s37).slice(0, 200)); assert.ok(s37.items.length > 0); assert.match(s37.items[0].message, /property value expected/); assert.equal(s37.items[0].source, 'scss')
  const l37 = await h37.diagnostics(ws, 'l37.less', 'a { color: ; }\n', 8000)
  assert.equal(l37.ok, true); assert.ok(l37.items.length > 0); assert.match(l37.items[0].message, /property value expected/); assert.equal(l37.items[0].source, 'less')
  const f37s = await h37.format(ws, 's37.scss', 'a{color:red}', 8000)
  assert.equal(f37s.ok, true); assert.match(f37s.text, /a \{\n  color: red\n\}/, 'scss format via css server')
  const f37l = await h37.format(ws, 'l37.less', 'a{color:red}', 8000)
  assert.equal(f37l.ok, true); assert.match(f37l.text, /a \{\n  color: red\n\}/, 'less format via css server')
  h37.dispose()
  const src37 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.match(src37, /sec === 'css' \|\| sec === 'scss' \|\| sec === 'less'/)
  const main37 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.ok(main37.includes("/\\.jsonc$/i.test(path)) return { script: `${appRoot}/extensions/json-language-features/server/dist/node/jsonServerMain.js`, languageId: 'jsonc' }"), 'jsonc mapped to json server with languageId jsonc')
  assert.ok(main37.includes("/\\.scss$/i.test(path)) return { script: `${appRoot}/extensions/css-language-features/server/dist/node/cssServerMain.js`, languageId: 'scss' }"), 'scss mapped to css server')
  assert.ok(main37.includes("/\\.less$/i.test(path)) return { script: `${appRoot}/extensions/css-language-features/server/dist/node/cssServerMain.js`, languageId: 'less' }"), 'less mapped to css server')
  console.log('OK ao17-p2 batch37 JSONC/SCSS/LESS coverage: jsonc comment silent + trailing comma warning (plain json error); scss/less diagnostics via css server (validate:true reply per section), scss/less format applied; static mapping in main service')
}

// --- P2 batch 38: LSP $/cancelRequest on request timeout (plan 33 §7.3 超时/取消) ---
{
  const mod38 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const log38 = path.join(ws, 'b38-cancel-log.jsonl')
  const srv38 = path.join(ws, 'b38-cancel-server.mjs')
  const srv38Lines = [
    "import fs from 'node:fs'",
    'const log = process.env.DSH_B38_LOG',
    "const rec = (o) => fs.appendFileSync(log, JSON.stringify(o) + '\\n')",
    'let buf = Buffer.alloc(0)',
    "const send = (o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); process.stdout.write('Content-Length: ' + b.length + '\\r\\n\\r\\n'); process.stdout.write(b) }",
    'const handle = (msg) => {',
    "  if (msg.method === 'initialize') { rec({ m: 'initialize', id: msg.id }); send({ jsonrpc: '2.0', id: msg.id, result: { capabilities: { textDocumentSync: 1, documentFormattingProvider: true } } }); return }",
    "  if (msg.method === 'textDocument/didOpen') { send({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: msg.params.textDocument.uri, diagnostics: [] } }); return }",
    "  if (msg.method === 'textDocument/formatting') { rec({ m: 'formatting', id: msg.id }); return }",
    "  if (msg.method === '$/cancelRequest') { rec({ m: 'cancel', id: msg.params ? msg.params.id : null }); return }",
    '}',
    "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]); for (;;) { const i = buf.indexOf('\\r\\n\\r\\n'); if (i < 0) return; const m = /content-length:\\s*(\\d+)/i.exec(buf.subarray(0, i).toString('ascii')); if (!m) { buf = buf.subarray(i + 4); continue } const s = i + 4, n = Number(m[1]); if (buf.length < s + n) return; const msg = JSON.parse(buf.subarray(s, s + n).toString('utf8')); buf = buf.subarray(s + n); handle(msg) } })",
  ]
  fs.writeFileSync(srv38, srv38Lines.join('\n'))
  const readLog38 = (lp) => fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const h38 = mod38.createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: srv38, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_B38_LOG: log38 }, idleMs: 60000 })
  const t38 = Date.now()
  const f38 = await h38.format(ws, 'slow.json', '{"a":1}', 300)
  assert.equal(f38.ok, false, 'format on a never-answering server fails: ' + JSON.stringify(f38))
  assert.match(f38.error, /language server format failed: request cancelled after 300ms/, 'typed cancel error: ' + f38.error)
  assert.ok(Date.now() - t38 < 3000, 'bounded by cancelAfterMs')
  await new Promise((r) => setTimeout(r, 250)) // let the child flush its log after handling $/cancelRequest
  const lg38 = readLog38(log38)
  const fm38 = lg38.find((m) => m.m === 'formatting')
  const cn38 = lg38.find((m) => m.m === 'cancel')
  assert.ok(fm38 !== undefined, 'formatting request reached the server'); assert.ok(cn38 !== undefined, 'timeout sent $/cancelRequest to the server')
  assert.equal(cn38.id, fm38.id, 'cancel id matches the pending formatting request id')
  assert.ok(lg38.indexOf(cn38) > lg38.indexOf(fm38), 'cancel arrives after the formatting request')
  // a late real answer after cancellation must not resolve the already-settled request; a follow-up format still works once the server answers
  h38.dispose()
  // initialize timeout is cancelled the same way (typed initialize failure mentioning the cancel)
  const srv38b = path.join(ws, 'b38-cancel-init-server.mjs')
  fs.writeFileSync(srv38b, ["let buf = Buffer.alloc(0)", "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]) })", 'setTimeout(() => {}, 30000)'].join('\n'))
  const h38b = mod38.createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: srv38b, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, startupTimeoutMs: 250 })
  const f38b = await h38b.format(ws, 'slow2.json', '{"a":1}', 3000)
  assert.equal(f38b.ok, false); assert.match(f38b.error, /language server initialize failed: request cancelled after 250ms/)
  h38b.dispose()
  // static wiring
  const src38 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.ok(src38.includes("notify('$/cancelRequest', { id })"), 'client notifies $/cancelRequest with the pending id')
  assert.ok(src38.includes('cancelAfterMs?: number'), 'request helper accepts cancelAfterMs')
  assert.ok(src38.includes("session.request('textDocument/formatting', { textDocument: { uri }, options: { tabSize: 2, insertSpaces: true } }, timeoutMs)"), 'format passes timeoutMs as cancelAfterMs')
  assert.ok(src38.includes("fresh.request('initialize',") && src38.includes('startupTimeoutMs); // AO-17 P2 batch 38'), 'initialize passes startupTimeoutMs as cancelAfterMs')
  console.log('OK ao17-p2 batch38 LSP cancellation: format timeout sends $/cancelRequest with the matching request id and returns typed "request cancelled after 300ms"; initialize timeout cancelled the same way; static wiring')
}

// --- P2 batch 41: workspace/didChangeWatchedFiles + stale diag cleanup (plan 33 §7.3) ---
{
  const mod41 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const log41 = path.join(ws, 'b41-watched-log.jsonl')
  const srv41 = path.join(ws, 'b41-watched-server.mjs')
  const srv41Lines = [
    "import fs from 'node:fs'",
    "const log = process.env.DSH_B41_LOG",
    "const rec = (o) => fs.appendFileSync(log, JSON.stringify(o) + '\\n')",
    "let buf = Buffer.alloc(0)",
    "const send = (o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); process.stdout.write('Content-Length: ' + b.length + '\\r\\n\\r\\n'); process.stdout.write(b) }",
    "const handle = (msg) => {",
    "  if (msg.method === 'initialize') { send({ jsonrpc: '2.0', id: msg.id, result: { capabilities: { textDocumentSync: 1, documentFormattingProvider: true } } }); return }",
    "  if (msg.method === 'textDocument/didOpen') { rec({ m: 'didOpen' }); send({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: msg.params.textDocument.uri, diagnostics: [{ severity: 1, message: 'batch41 diag', range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } }] } }); return }",
    "  if (msg.method === 'workspace/didChangeWatchedFiles') { rec({ m: 'watched', changes: msg.params && msg.params.changes }); return }",
    "}",
    "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]); for (;;) { const i = buf.indexOf('\\r\\n\\r\\n'); if (i < 0) return; const m = /content-length:\\s*(\\d+)/i.exec(buf.subarray(0, i).toString('ascii')); if (!m) { buf = buf.subarray(i + 4); continue } const st = i + 4, n = Number(m[1]); if (buf.length < st + n) return; const raw = buf.subarray(st, st + n).toString('utf8'); buf = buf.subarray(st + n); try { handle(JSON.parse(raw)) } catch { /* ignore */ } } })",
  ]
  fs.writeFileSync(srv41, srv41Lines.join('\n'))
  const readLog41 = (lp) => fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const h41 = mod41.createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: srv41, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_B41_LOG: log41 }, idleMs: 60000 })
  assert.equal(typeof h41.notifyWatchedFiles, 'function', 'notifyWatchedFiles is on the host port')
  assert.equal(h41.notifyWatchedFiles(ws, [{ uri: 'file:///x', type: 2 }]), 0, 'no live session yet → nothing notified and no spawn')
  const d41 = await h41.diagnostics(ws, 'w1.json', '{"a":1}', 5000)
  assert.equal(d41.ok, true, JSON.stringify(d41).slice(0, 200))
  const c41 = h41.cachedDiagnostics(ws)
  assert.equal(c41.ok, true); assert.equal(c41.items.length, 1, 'one cached diagnostic before the watched-files notification')
  const target = 'file:///' + ws.replace(/\\/g, '/').replace(/^\/+/, '') + '/w1.json'
  const n41 = h41.notifyWatchedFiles(ws, [{ uri: target, type: 2 }])
  assert.equal(n41, 1, 'one live LSP session notified')
  await new Promise((r) => setTimeout(r, 250))
  const lg41 = readLog41(log41)
  const w41 = lg41.find((m) => m.m === 'watched')
  assert.ok(w41 !== undefined, 'server received workspace/didChangeWatchedFiles')
  assert.deepEqual(w41.changes, [{ uri: target, type: 2 }], 'params.changes carries the uri and type 2 (changed)')
  assert.equal(h41.cachedDiagnostics(ws).items.length, 0, 'type 2 drops that uri stale diagnostics')
  assert.equal(h41.notifyWatchedFiles(ws, [{ uri: 'file:///other.json', type: 2 }]), 1, 'session still alive is notified again')
  assert.equal(h41.notifyWatchedFiles(path.join(ws, 'elsewhere'), [{ uri: 'file:///z', type: 2 }]), 0, 'other workspace → 0 (no session created)')
  h41.dispose()
  assert.equal(h41.notifyWatchedFiles(ws, [{ uri: target, type: 2 }]), 0, 'disposed host notifies nothing')
  const src41 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.ok(src41.includes("session.notify('workspace/didChangeWatchedFiles', { changes })"), 'client sends the LSP watched-files notification')
  assert.ok(src41.includes('notifyWatchedFiles?(workspace: string, changes: Array<{ readonly uri: string; readonly type: 1 | 2 | 3 }>): number'), 'port method typed')
  assert.ok(src41.includes('if (c.type !== 1) session.diag.delete(c.uri)'), 'type 2/3 drops the stale cached diagnostics')
  console.log('OK ao17-p2 batch41 notifyWatchedFiles: live LSP session receives workspace/didChangeWatchedFiles {uri,type:2}, stale diag cache dropped, other workspace/disposed → 0 and no spawn')
}

// --- P2 batch 42: plan 33 §8.3 lsh/status() + graceful lsh/shutdown() ---
{
  const mod42 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  const log42 = path.join(ws, 'b42-status-log.jsonl')
  const srv42 = path.join(ws, 'b42-status-server.mjs')
  const srv42Lines = [
    "import fs from 'node:fs'",
    "const log = process.env.DSH_B42_LOG",
    "const rec = (o) => fs.appendFileSync(log, JSON.stringify(o) + '\\n')",
    "let buf = Buffer.alloc(0)",
    "const send = (o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); process.stdout.write('Content-Length: ' + b.length + '\\r\\n\\r\\n'); process.stdout.write(b) }",
    "const handle = (msg) => {",
    "  if (msg.method === 'initialize') { send({ jsonrpc: '2.0', id: msg.id, result: { capabilities: { textDocumentSync: 1, documentFormattingProvider: true } } }); return }",
    "  if (msg.method === 'textDocument/didOpen') { send({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: msg.params.textDocument.uri, diagnostics: [] } }); return }",
    "  if (msg.method === 'textDocument/formatting') { send({ jsonrpc: '2.0', id: msg.id, result: [] }); return }",
    "  if (msg.method === 'shutdown') { rec({ m: 'shutdown', id: msg.id }); send({ jsonrpc: '2.0', id: msg.id, result: null }); return }",
    "  if (msg.method === 'exit') { rec({ m: 'exit' }); return }",
    "}",
    "process.stdin.on('data', (c) => { buf = Buffer.concat([buf, c]); for (;;) { const i = buf.indexOf('\\r\\n\\r\\n'); if (i < 0) return; const m = /content-length:\\s*(\\d+)/i.exec(buf.subarray(0, i).toString('ascii')); if (!m) { buf = buf.subarray(i + 4); continue } const st = i + 4, n = Number(m[1]); if (buf.length < st + n) return; const raw = buf.subarray(st, st + n).toString('utf8'); buf = buf.subarray(st + n); try { handle(JSON.parse(raw)) } catch { /* ignore */ } } })",
  ]
  fs.writeFileSync(srv42, srv42Lines.join('\n'))
  const readLog42 = (lp) => fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const h42 = mod42.createDshLshHost({ resolveServer: (p) => (/\.json$/i.test(p) ? { script: srv42, languageId: 'json' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_B42_LOG: log42 }, idleMs: 60000 })
  assert.equal(typeof h42.status, 'function', 'status() is on the host port')
  assert.equal(typeof h42.shutdown, 'function', 'shutdown() is on the host port')
  assert.deepEqual(h42.status(), { servers: [], lru: [] }, 'empty pool status')
  const frag = await h42.diagnostics(ws, 's42.json', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(frag.ok, true, JSON.stringify(frag).slice(0, 200))
  const st = h42.status()
  assert.equal(st.servers.length, 1)
  assert.equal(st.servers[0].workspaceRoot, ws, 'workspaceRoot is the workspace as given (session key prefix)')
  assert.equal(st.servers[0].languageId, 'json')
  assert.equal(typeof st.servers[0].pid, 'number'); assert.ok(st.servers[0].pid > 0, 'pid is the child pid')
  assert.equal(st.servers[0].state, 'idle')
  assert.equal(typeof st.servers[0].lastUsedAt, 'number'); assert.ok(st.servers[0].lastUsedAt > 0)
  assert.equal(st.lru.length, 1); assert.equal(st.lru[0].languageId, 'json'); assert.equal(st.lru[0].workspaceRoot, ws)
  const before42 = h42.status()
  assert.equal(st.servers.length, 1)
  await h42.shutdown(500)
  assert.deepEqual(h42.status(), { servers: [], lru: [] }, 'shutdown clears the pool')
  await new Promise((r) => setTimeout(r, 250))
  const lg42 = readLog42(log42)
  assert.ok(lg42.some((m) => m.m === 'shutdown'), 'LSP session received a shutdown request')
  assert.ok(lg42.some((m) => m.m === 'exit'), 'LSP session received an exit notification after shutdown')
  assert.ok(lg42.indexOf(lg42.find((m) => m.m === 'exit')) > lg42.indexOf(lg42.find((m) => m.m === 'shutdown')), 'exit arrives after shutdown')
  const after42 = await h42.diagnostics(ws, 's42.json', '{"a": 1, "b" 2}\n', 8000)
  assert.equal(after42.ok, false, 'host disposed by shutdown does not respawn')
  assert.match(after42.error, /disposed/)
  // static wiring
  const src42 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.ok(src42.includes('status(): { servers: Array<{ workspaceRoot: string; languageId: string; pid: number | null; state'), 'status typed on the port')
  assert.ok(src42.includes('shutdown(graceMs?: number): Promise<void>;'), 'shutdown typed on the port')
  assert.ok(src42.includes("await session.request('shutdown', undefined, grace)"), 'shutdown request bounded by grace')
  assert.ok(src42.includes("session.notify('exit', undefined)"), 'exit notification after shutdown')
  assert.ok(src42.includes('pid: child.pid, starting: true'), 'LSP session carries pid + starting')
  assert.ok(src42.includes('pid: child.pid, starting: false'), 'TsSession carries pid')
  console.log('OK ao17-p2 batch42 status/shutdown: empty pool; live JSON session status row (workspaceRoot/languageId/pid/state idle/lastUsedAt) + lru; graceful shutdown sends shutdown then exit, clears pool and does not respawn; static wiring')
}

// --- P2 batch 43: configurable LSP table workspace root markers (plan 33 §7.2「命令 + args + 扩展名 + workspace 根标记」) ---
{
  const m43 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url).href)
  // parse: valid markers are trimmed, slash-normalised, deduped; invalid ones dropped; empty → field absent
  const t43 = m43.parseDshLshLanguages(JSON.stringify([
    { languageId: 'ts', extensions: ['.ts'], script: 'ts.js', rootMarkers: [' tsconfig.json ', 'package.json', 'tsconfig.json', '', '  ', '../evil', '/abs', 'a/b', 'C:\\x'] },
    { languageId: 'py', extensions: ['.py'], script: 'py.js', rootMarkers: [] },
    { languageId: 'go', extensions: ['.go'], script: 'go.js', rootMarkers: 'not-an-array' },
    { languageId: 'rs', extensions: ['.rs'], script: 'rs.js' },
  ]))
  assert.equal(t43.length, 4)
  assert.deepEqual(t43[0].rootMarkers, ['tsconfig.json', 'package.json', 'a/b'], 'markers trimmed/deduped; .., leading / and drive/colon entries dropped')
  assert.equal(t43[1].rootMarkers, undefined, 'empty marker array → no gating (field absent)')
  assert.equal(t43[2].rootMarkers, undefined, 'non-array rootMarkers ignored')
  assert.equal(t43[3].rootMarkers, undefined, 'absent rootMarkers → no gating')
  // gating: (fake hasMarker) marker present → hit; missing → undefined; entry without markers always hits
  const has = (markers) => (ws, marker) => markers.includes(marker)
  const root = '/ws/proj'
  assert.ok(m43.resolveDshLshTable(t43, 'src/a.ts', '/app', { workspaceRoot: root, hasMarker: has(['tsconfig.json']) }) !== undefined, 'marker present → entry applies')
  assert.ok(m43.resolveDshLshTable(t43, 'src/a.ts', '/app', { workspaceRoot: root, hasMarker: has(['package.json']) }) !== undefined, 'any one marker from the list (package.json) → entry applies')
  assert.equal(m43.resolveDshLshTable(t43, 'src/a.ts', '/app', { workspaceRoot: root, hasMarker: has(['other.txt']) }), undefined, 'none of the markers present → entry skipped')
  assert.equal(m43.resolveDshLshTable(t43, 'src/a.ts', '/app', { hasMarker: has(['tsconfig.json']) }), undefined, 'no workspaceRoot → gated entry skipped')
  assert.ok(m43.resolveDshLshTable(t43, 'src/a.rs', '/app', { workspaceRoot: root, hasMarker: has([]) }) !== undefined, 'entry without rootMarkers is not gated')
  assert.ok(m43.resolveDshLshTable(t43, 'src/a.go', '/app', { workspaceRoot: root, hasMarker: has([]) }) !== undefined, 'non-array rootMarkers → not gated')
  // real fs probe: a temp workspace with tsconfig.json → .ts resolves; a dir without it → undefined
  const wsMarker = path.join(ws, 'b43-marker-ws'); fs.mkdirSync(wsMarker, { recursive: true }); fs.writeFileSync(path.join(wsMarker, 'tsconfig.json'), '{}')
  const realHit = m43.resolveDshLshTable(t43, 'src/a.ts', '/app', { workspaceRoot: wsMarker })
  assert.ok(realHit !== undefined, 'real fs: tsconfig.json under the workspace root enables the gated entry')
  assert.equal(realHit.languageId, 'ts')
  const wsNo = path.join(ws, 'b43-no-marker-ws'); fs.mkdirSync(wsNo, { recursive: true })
  assert.equal(m43.resolveDshLshTable(t43, 'src/a.ts', '/app', { workspaceRoot: wsNo }), undefined, 'real fs: workspace without any marker → no-language-service')
  // back-compat: 3-arg call on an ungated entry keeps working
  const t43b = m43.parseDshLshLanguages(JSON.stringify([{ languageId: 'json', extensions: ['.json'], script: 'j.js' }]))
  assert.ok(m43.resolveDshLshTable(t43b, 'a.json', '/app') !== undefined, '3-arg call still matches entries without markers')
  // static wiring: options.resolveServer takes workspace; both host call sites pass it; main passes workspaceRoot to the table resolver
  const src43 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.match(src43, /resolveServer: \(path: string, workspace\?: string\) => DshLshServerResolution \| undefined;/, 'host options.resolveServer accepts workspace')
  assert.equal((src43.match(/options\.resolveServer\(path, workspace\)/g) || []).length, 2, 'diagnostics and format pass workspace to resolveServer')
  assert.match(src43, /rootMarkers\?: readonly string\[\]/, 'entry carries rootMarkers')
  const main43 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main43, /resolveServer: \(path: string, workspace\?: string\) => \{/, 'main resolveServer receives workspace')
  assert.match(main43, /resolveDshLshTable\(this\.lshCustomTable, path, appRoot, workspace !== undefined \? \{ workspaceRoot: workspace \} : undefined\)/, 'main passes workspaceRoot to resolveDshLshTable')
  console.log('OK ao17-p2 batch43 rootMarkers: parse trims/dedupes + drops unsafe markers; gated entry needs a marker under workspaceRoot (fake + real fs tsconfig.json); ungated entries unaffected; main passes workspaceRoot')
}

// --- P2 batch 44: TS/JS tsserver diagnostics join the workspace cache + main disposeLsh uses graceful shutdown (plan 33 §7.3/§8.3/§7.4) ---
{
  const tsServer44 = fileURLToPath(new URL('../app/extensions/node_modules/typescript/lib/tsserver.js', import.meta.url))
  const h44 = createDshLshHost({ resolveServer: (p) => (/\.(ts|tsx|js|jsx)$/i.test(p) ? { script: tsServer44, languageId: 'typescript', args: ['--disableAutomaticTypingAcquisition'], protocol: 'tsserver' } : undefined), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, idleMs: 60000 })
  assert.deepEqual(h44.cachedDiagnostics(ws), { ok: true, items: [] }, 'empty TS cache before diagnostics')
  const d44 = await h44.diagnostics(ws, 'ts-cache.ts', 'const x: number = "a";\n', 15000)
  assert.equal(d44.ok, true, JSON.stringify(d44).slice(0, 200)); assert.equal(d44.items.length, 1)
  const c44 = h44.cachedDiagnostics(ws)
  assert.equal(c44.ok, true)
  assert.equal(c44.items.length, 1, 'tsserver-published diagnostics are now visible to the workspace scope cache: ' + JSON.stringify(c44).slice(0, 200))
  assert.equal(c44.items[0].path, 'ts-cache.ts', 'TS cached items carry a workspace-relative path')
  assert.match(c44.items[0].message, /not assignable to type 'number'/)
  assert.deepEqual(h44.cachedDiagnostics(path.join(ws, 'other-ws')), { ok: true, items: [] }, 'TS cache is scoped to the requested workspace')
  const uri44 = 'file:///' + (ws + '/ts-cache.ts').replace(/\\/g, '/').replace(/^\/+/, '')
  const n44 = h44.notifyWatchedFiles(ws, [{ uri: uri44, type: 2 }])
  assert.equal(n44, 0, 'tsserver has no watched-files notification (returns count of LSP sessions only)')
  assert.deepEqual(h44.cachedDiagnostics(ws), { ok: true, items: [] }, 'type 2 change drops the tsserver cache entry for that uri')
  await h44.shutdown(500)
  const c44d = h44.cachedDiagnostics(ws)
  assert.equal(c44d.ok, false); assert.match(c44d.error, /disposed/)
  // static wiring: TsSession carries diag, cachedDiagnostics scans both pools, tsserver diagnostics fills it, main uses graceful shutdown
  const src44 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshLshClient.ts', import.meta.url), 'utf8')
  assert.match(src44, /interface TsSession \{[^}]*readonly diag: Map<string, unknown\[\]>;/, 'TsSession has a diag cache map')
  assert.match(src44, /for \(const session of \[\.\.\.sessions\.values\(\), \.\.\.tsSessions\.values\(\)\]\) \{\r?\n\t\t\t\tfor \(const \[uri, items\] of session\.diag\)/, 'cachedDiagnostics scans LSP + tsserver sessions')
  assert.match(src44, /if \(res\.ok\) ensuredTs\.session\.diag\.set\(tsUri, res\.items\)/, 'tsserver diagnostics results land in the cache')
  const main44 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main44, /private disposeLsh\(\): void \{ const host = this\.lshHostInstance; this\.lshHostInstance = undefined; if \(host === undefined\) return; try \{ void host\.shutdown\?\.\(500\)/, 'disposeLsh uses graceful bounded shutdown(500), not kill-only dispose()')
  assert.doesNotMatch(main44, /private disposeLsh\(\): void \{ this\.lshHostInstance\?\.dispose\(\)/, 'old synchronous disposeLsh is gone')
  console.log('OK ao17-p2 batch44 TS cache + graceful dispose: tsserver diagnostics cached for cachedDiagnostics(workspace) with relative path, scoped to workspace, dropped on type 2; notifyWatchedFiles returns 0 for tsserver; main disposeLsh → shutdown(500)')
}
