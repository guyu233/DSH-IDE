#!/usr/bin/env node
/**
 * AO-17 P1 (model B) first batch — headless capability executor and dispatcher headless branch.
 * Pure logic (injected git port); no Electron.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
const { createDshHeadlessExecutor, groupPorcelainCounts } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url).href)

// porcelain parser mirrors the Host scm_status group labels
assert.deepEqual(groupPorcelainCounts(' M a.ts\n?? b.ts\nA  c.ts\n'), [{ label: 'Modification', count: 1 }, { label: 'Untracked', count: 1 }, { label: 'Addition', count: 1 }])
assert.deepEqual(groupPorcelainCounts(''), [])
assert.deepEqual(groupPorcelainCounts('UU conflict.ts\n'), [{ label: 'Conflict', count: 1 }])

let calls = []
const git = async (args, cwd) => { calls.push([args, cwd]); return { stdout: ' M a.ts\n?? b.ts\n', code: 0 } }
const ex = createDshHeadlessExecutor({ runGit: git })
const r = await ex.execute({ id: 'j1', capability: 'ide.scmStatus', args: {}, target: { workspace: 'C:/work/a' } })
assert.equal(r.ok, true)
assert.equal(r.value.repositoryCount, 1)
assert.equal(r.value.repositories[0].root, '.')
assert.deepEqual(r.value.repositories[0].groups, [{ label: 'Modification', count: 1 }, { label: 'Untracked', count: 1 }])
assert.equal(calls.length, 1); assert.deepEqual(calls[0][0], ['-C', 'C:/work/a', 'status', '--porcelain=v1'])

// no workspace → typed error (no git call)
calls = []
const r2 = await ex.execute({ id: 'j2', capability: 'ide.scmStatus', args: {} })
assert.equal(r2.ok, false); assert.match(r2.error, /needs a workspace/)
assert.equal(calls.length, 0)

// git non-zero → error text
const exFail = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', stderr: 'not a git repository', code: 128 }) })
const r3 = await exFail.execute({ id: 'j3', capability: 'ide.scmStatus', args: {}, target: { workspace: 'C:/nope' } })
assert.equal(r3.ok, false); assert.match(r3.error, /git exited 128/)
// git throws → error
const exThrow = createDshHeadlessExecutor({ runGit: async () => { throw new Error('ENOENT git') } })
const r4 = await exThrow.execute({ id: 'j4', capability: 'ide.scmStatus', args: {}, target: { workspace: 'C:/nope' } })
assert.equal(r4.ok, false); assert.match(r4.error, /git unavailable: ENOENT git/)

// empty snapshot answers (windowless)
const r5 = await ex.execute({ id: 'j5', capability: 'ide.buffers', args: {} })
assert.deepEqual(r5, { ok: true, value: { count: 0, buffers: [], stale: true, source: 'headless' } })
const r6 = await ex.execute({ id: 'j6', capability: 'ide.searchView', args: {} })
assert.equal(r6.ok, true); assert.equal(r6.value.open, false)
const r7 = await ex.execute({ id: 'j7', capability: 'ide.diagnostics', args: {} })
assert.equal(r7.ok, false); assert.match(r7.error, /no-language-service/) // AO-17 P2: diagnostics is now an LSH capability; without the port it fails typed

console.log('OK ao17-p1 headless executor: scmStatus porcelain grouping + workspace/git error paths; buffers/searchView windowless shapes; unknown capability typed error')
// --- dispatcher headless branch: required:'headless' runs the injected executor and reports the outcome ---
const { createDshCapabilityDispatcher } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshCapabilityDispatcher.ts', import.meta.url).href)
const reported = []
const d = createDshCapabilityDispatcher({ windows: () => [], send: () => { throw new Error('no window should be used') }, report: async (r) => { reported.push(r) }, headless: (job) => ex.execute(job) })
const dec = d.dispatch({ id: 'h1', capability: 'ide.scmStatus', args: {}, target: { workspace: 'C:/work/a' }, required: 'headless' })
assert.equal(dec.kind, 'headless')
await new Promise(r => setTimeout(r, 30))
assert.equal(reported.length, 1); assert.equal(reported[0].id, 'h1'); assert.equal(reported[0].ok, true)
assert.equal(reported[0].value.repositories[0].groups[0].label, 'Modification')
// ui capability with required:'headless' is refused (no headless execution)
const dec2 = d.dispatch({ id: 'h2', capability: 'ide.openFile', args: {}, required: 'headless' })
assert.equal(dec2.kind, 'error')
await new Promise(r => setTimeout(r, 30))
assert.equal(reported[1].ok, false)
// without an executor the previous typed failure is kept
const reported2 = []
const d2 = createDshCapabilityDispatcher({ windows: () => [], send: () => {}, report: async (r) => { reported2.push(r) } })
d2.dispatch({ id: 'h3', capability: 'ide.scmStatus', args: {}, target: { workspace: 'C:/work/a' }, required: 'headless' })
await new Promise(r => setTimeout(r, 30))
assert.equal(reported2[0].ok, false); assert.match(reported2[0].error, /headless executor is not available yet/)
console.log('OK ao17-p1 dispatcher headless branch: required:headless → injected executor → report ok; ui capability refused; absent executor keeps prior typed error')

// --- zero-window headless fallback (P1 batch 2): implemented capabilities only ---
const { decideDshDispatch: decideMirror, DSH_HEADLESS_CAPABILITIES } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshCapabilityDispatcher.ts', import.meta.url).href)
const win = (windowId, workspace, focused) => ({ windowId, workspace, focused })
for (const cap of ['ide.scmStatus', 'ide.buffers', 'ide.searchView']) {
  assert.ok(DSH_HEADLESS_CAPABILITIES.has(cap))
  const d = decideMirror({ capability: cap, required: 'any' }, [])
  assert.equal(d.kind, 'headless'); assert.equal(d.reason, 'headless-fallback'); assert.equal(d.workerId, 'headless:host')
}
// a window-ready capability still prefers the window when one is ready
assert.equal(decideMirror({ capability: 'ide.scmStatus', required: 'any' }, [win('w1', 'c:/a', true)]).kind, 'window')
// not-implemented headless capability keeps typed error
assert.equal(decideMirror({ capability: 'ide.context', required: 'any' }, []).code, 'no-window-for-capability')
// UI capability stays no-window
assert.equal(decideMirror({ capability: 'ide.openFile', required: 'any' }, []).code, 'no-window')
// kernel dispatcher mirrors the same fallback
const { decideDispatch: decideKernel, HEADLESS_CAPABILITIES } = await import('../src/kernel/capability/dispatcher.ts')
for (const cap of ['ide.scmStatus', 'ide.buffers', 'ide.searchView']) {
  assert.ok(HEADLESS_CAPABILITIES.has(cap))
  const d = decideKernel({ capability: cap, required: 'any' }, [])
  assert.equal(d.kind, 'headless'); assert.equal(d.reason, 'headless-fallback')
}
assert.equal(decideKernel({ capability: 'ide.context', required: 'any' }, []).code, 'no-window-for-capability')
console.log('OK ao17-p1 zero-window headless fallback: scmStatus/buffers/searchView → headless:host when no ready window; window preferred when ready; others keep typed errors; kernel + mirror agree')


// --- P1 batch 4: windowClosed fails in-flight jobs for a destroyed window (window-closing) ---
{
  const reported3 = []
  const d3 = createDshCapabilityDispatcher({ windows: () => [{ windowId: 'win:1', workspace: 'c:/work/a', focused: true }], send: () => {}, report: async (r) => { reported3.push(r) }, timeoutMs: 60_000 })
  d3.dispatch({ id: 'wc1', capability: 'ide.diagnostics', args: {}, target: { windowId: 'win:1' } })
  assert.equal(d3.snapshot().pending, 1)
  const failed = d3.windowClosed('1')
  assert.equal(failed, 1)
  await new Promise(r => setTimeout(r, 30))
  assert.equal(reported3.length, 1); assert.equal(reported3[0].ok, false); assert.match(reported3[0].error, /window-closing/)
  assert.equal(d3.snapshot().pending, 0)
  // other window's pending job is untouched
  const d4 = createDshCapabilityDispatcher({ windows: () => [{ windowId: 'win:1', workspace: 'c:/work/a', focused: true }, { windowId: 'win:2', workspace: 'c:/work/b', focused: false }], send: () => {}, report: async () => {}, timeoutMs: 60_000 })
  d4.dispatch({ id: 'wc2', capability: 'ide.diagnostics', args: {}, target: { windowId: 'win:1' } })
  d4.dispatch({ id: 'wc3', capability: 'ide.diagnostics', args: {}, target: { windowId: 'win:2' } })
  assert.equal(d4.windowClosed('1'), 1)
  assert.equal(d4.snapshot().pending, 1)
  d4.windowClosed('2'); assert.equal(d4.snapshot().pending, 0)
  console.log('OK ao17-p1 windowClosed: in-flight jobs for a destroyed window report window-closing and clear; other windows untouched')
}


// --- P1 batch 5: windowless ide.searchView real ripgrep search with args.query ---
{
  const lines = [
    JSON.stringify({ type: 'match', data: { path: { text: './src/a.ts' }, line_number: 3, lines: { text: 'const foo = 1\n' }, submatches: [{ start: 6, end: 9 }] } }),
    JSON.stringify({ type: 'begin', data: { path: { text: './src/a.ts' } } }),
    JSON.stringify({ type: 'match', data: { path: { text: 'src/b.ts' }, line_number: 7, lines: { text: 'foo()\n' }, submatches: [{ start: 0, end: 3 }] } }),
  ].join('\n')
  let calls = []
  const rgEx = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), runRg: async (args, cwd) => { calls.push([args, cwd]); return { stdout: lines, code: 0 } } })
  const sr = await rgEx.execute({ id: 's1', capability: 'ide.searchView', args: { query: 'foo', limit: 10 }, target: { workspace: 'C:/work/a' } })
  assert.equal(sr.ok, true); assert.equal(sr.value.open, true); assert.equal(sr.value.query, 'foo'); assert.equal(sr.value.count, 2); assert.equal(sr.value.fileCount, 2)
  assert.deepEqual(sr.value.matches[0], { label: 'src/a.ts:3', path: 'src/a.ts', line: 3, preview: 'foo' })
  assert.deepEqual(calls[0][0], ['--json', '--color', 'never', '-e', 'foo', '.']); assert.equal(calls[0][1], 'C:/work/a')
  // no query keeps the closed-view shape (no rg call)
  calls = []
  const sr0 = await rgEx.execute({ id: 's0', capability: 'ide.searchView', args: {} })
  assert.equal(sr0.value.open, false); assert.equal(calls.length, 0)
  // query but no runRg port → typed error
  const rgNoPort = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }) })
  const sr1 = await rgNoPort.execute({ id: 's2', capability: 'ide.searchView', args: { query: 'x' }, target: { workspace: 'C:/a' } })
  assert.equal(sr1.ok, false); assert.match(sr1.error, /needs a ripgrep port/)
  // query but no workspace → error
  const sr2 = await rgEx.execute({ id: 's3', capability: 'ide.searchView', args: { query: 'x' } })
  assert.equal(sr2.ok, false); assert.match(sr2.error, /needs a workspace/)
  // rg exit 2 → error
  const rgBad = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), runRg: async () => ({ stdout: '', stderr: 'bad pattern', code: 2 }) })
  const sr3 = await rgBad.execute({ id: 's4', capability: 'ide.searchView', args: { query: 'x' }, target: { workspace: 'C:/a' } })
  assert.equal(sr3.ok, false); assert.match(sr3.error, /ripgrep exited 2/)
  console.log('OK ao17-p1 searchView ripgrep: args.query runs rg --json in workspace, parses match lines (path/line/preview), no query → closed shape; no port/no workspace/rg error typed')
}


// --- P2 batch 3: windowless ide.diagnostics / ide.format route to headless LSH ---
{
  assert.equal(decideMirror({ capability: 'ide.diagnostics', required: 'any' }, []).kind, 'headless')
  assert.equal(decideMirror({ capability: 'ide.diagnostics', required: 'any' }, []).reason, 'lsh-fallback')
  assert.equal(decideMirror({ capability: 'ide.format', required: 'any' }, []).reason, 'lsh-fallback')
  assert.equal(decideMirror({ capability: 'ide.format', required: 'headless' }, []).kind, 'headless')
  assert.equal(decideMirror({ capability: 'ide.format', required: 'any' }, [win('win:1', 'c:/work/a', true)]).kind, 'window')
  assert.equal(decideMirror({ capability: 'ide.openFile', required: 'headless' }, []).code, 'target-unavailable')
  assert.equal(decideKernel({ capability: 'ide.diagnostics', required: 'any' }, []).reason, 'lsh-fallback')
  assert.equal(decideKernel({ capability: 'ide.format', required: 'headless' }, []).kind, 'headless')

  // executor with fake LSH + files ports
  let written = null
  let diagArgs = null
  const files = { read: async (p) => (p.endsWith('bad.json') ? '{oops}' : '{"a":1}'), write: async (p, t) => { written = [p, t]; return { ok: true } } }
  const lsh = {
    diagnostics: async (ws, p, text, ms) => { diagArgs = [ws, p, text, ms]; return { ok: true, items: [{ path: p, severity: 'error', message: 'Colon expected', startLine: 1, startColumn: 4, endLine: 1, endColumn: 5, source: 'json', code: null }, { path: p, severity: 'info', message: 'hint' }] } },
    format: async (ws, p, text, ms) => ({ ok: true, text: p.endsWith('dirty.json') ? '{\n  "a": 1\n}' : null }),
  }
  const lx = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), lsh, files })
  const d = await lx.execute({ id: 'd1', capability: 'ide.diagnostics', args: { path: 'bad.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(d.ok, true); assert.equal(d.value.count, 1); assert.equal(d.value.items.length, 1); assert.equal(d.value.items[0].message, 'Colon expected'); assert.equal(d.value.path, 'bad.json'); assert.equal(d.value.source, 'lsh')
  assert.deepEqual(diagArgs.slice(0, 3), ['C:/work/a', 'bad.json', '{oops}'])
  assert.equal((await lx.execute({ id: 'd2', capability: 'ide.diagnostics', args: { path: '../secret.json' }, target: { workspace: 'C:/work/a' } })).ok, false)
  const d3 = await lx.execute({ id: 'd3', capability: 'ide.diagnostics', args: { path: 'bad.json' }, target: { workspace: 'C:/work/a' } })
  const f = await lx.execute({ id: 'f1', capability: 'ide.format', args: { path: 'dirty.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(f.ok, true); assert.equal(f.value.formatted, true); assert.equal(written[0], 'C:/work/a/dirty.json'); assert.match(written[1], /\n  "a": 1\n/)
  const f2 = await lx.execute({ id: 'f2', capability: 'ide.format', args: { path: 'clean.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(f2.ok, true); assert.equal(f2.value.formatted, false); assert.equal(f2.value.reason, 'no edits')
  const noLsh = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }) })
  assert.match((await noLsh.execute({ id: 'd4', capability: 'ide.diagnostics', args: { path: 'a.json' }, target: { workspace: 'C:/work/a' } })).error, /no-language-service/)
  console.log('OK ao17-p2 LSH routing: windowless diagnostics/format → headless lsh-fallback (required:headless allowed); window still wins; executor diagnostics via lsh port (only error/warning items, path guard), format writes through files port, no edits shape, missing LSH → no-language-service')
}

// AO-17 P1 buffers snapshot: persisted renderer list → headless ide.buffers returns it with stale:true; absent → empty shape
{
  const exBuf = createDshHeadlessExecutor({ runGit: git, buffers: { read: async () => [{ path: 'a.ts', languageId: 'typescript', length: 10, preview: 'const a=1;' }] } })
  const rb = await exBuf.execute({ id: 'jb1', capability: 'ide.buffers', args: {} })
  assert.equal(rb.ok, true); assert.equal(rb.value.count, 1); assert.equal(rb.value.stale, true); assert.equal(rb.value.buffers[0].path, 'a.ts'); assert.equal(rb.value.source, 'headless')
  const exBufEmpty = createDshHeadlessExecutor({ runGit: git, buffers: { read: async () => null } })
  const rb2 = await exBufEmpty.execute({ id: 'jb2', capability: 'ide.buffers', args: {} })
  assert.deepEqual(rb2, { ok: true, value: { count: 0, buffers: [], stale: true, source: 'headless' } })
  console.log('OK ao17-p1 headless ide.buffers snapshot: persisted buffers returned with stale:true + count; null snapshot → empty shape')
}

// --- P1 batch 16: windowless ide.statPath (workspace boundary + .dshignore) ---
{
  const lines = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url), 'utf8')
  assert.match(lines, /case 'ide\.statPath':\s*return statPath\(job\)/)
  const { parseDshIgnore, isDshIgnoredByRules } = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url).href)
  assert.equal(typeof parseDshIgnore, 'function')
  // pure ignore matcher: gitignore subset rules
  const rules = parseDshIgnore('# comment\nsecret.txt\nbuild/\n*.log\n!keep.log\n/dist/\n')
  assert.equal(isDshIgnoredByRules(rules, 'secret.txt'), true)
  assert.equal(isDshIgnoredByRules(rules, 'a/secret.txt'), true)
  assert.equal(isDshIgnoredByRules(rules, 'build/out.js'), true)
  assert.equal(isDshIgnoredByRules(rules, 'x/y/build/out.js'), true)
  assert.equal(isDshIgnoredByRules(rules, 'logs/debug.log'), true)
  assert.equal(isDshIgnoredByRules(rules, 'keep.log'), false)
  assert.equal(isDshIgnoredByRules(rules, 'src/dist/a.ts'), false)
  assert.equal(isDshIgnoredByRules(rules, 'dist/a.ts'), true)
  assert.equal(isDshIgnoredByRules(rules, 'src/main.ts'), false)

  const ignoreFile = 'secret.txt\nbuild/\n'
  const seen = []
  let tree = { 'a.ts': 'file', 'src': 'folder', 'missing.ts': 'missing' }
  const files = {
    read: async (p) => (p.endsWith('/.dshignore') ? ignoreFile : null),
    write: async () => ({ ok: true }),
    stat: async (p) => { seen.push(p); return tree[Object.keys(tree).find(k => p.toLowerCase().endsWith('/' + k.toLowerCase()))] ?? tree[Object.keys(tree).find(k => p.toLowerCase() === k.toLowerCase())] ?? 'missing' },
  }
  const sx = createDshHeadlessExecutor({ runGit: git, files })
  const sp = async (args, ws = 'C:/work/a') => sx.execute({ id: 'sp', capability: 'ide.statPath', args, target: { workspace: ws } })
  const file = await sp({ path: 'a.ts' })
  assert.equal(file.ok, true); assert.equal(file.value.kind, 'file'); assert.equal(file.value.path, 'a.ts'); assert.equal(file.value.source, 'headless')
  assert.equal((await sp({ path: 'src' })).value.kind, 'folder')
  assert.equal((await sp({ path: 'missing.ts' })).value.kind, 'missing')
  assert.equal((await sp({ path: '' })).value.kind, 'missing')
  assert.equal((await sp({})).value.kind, 'missing')
  assert.equal((await sp({ path: '../outside.ts' })).ok, false)
  assert.equal((await sp({ path: 'secret.txt' })).ok, false); assert.match((await sp({ path: 'secret.txt' })).error, /\.dshignore/)
  assert.equal((await sp({ path: 'build/out.js' })).ok, false)
  assert.equal((await sp({ path: 'a.ts' }, null)).ok, false)
  const noWs = await sx.execute({ id: 'sp0', capability: 'ide.statPath', args: { path: 'a.ts' } })
  assert.equal(noWs.ok, false); assert.match(noWs.error, /needs a workspace/)
  // absent files.stat port → typed error
  const noStat = createDshHeadlessExecutor({ runGit: git, files: { read: async () => null, write: async () => ({ ok: true }) } })
  const nr = await noStat.execute({ id: 'sp1', capability: 'ide.statPath', args: { path: 'a.ts' }, target: { workspace: 'C:/work/a' } })
  assert.equal(nr.ok, false); assert.match(nr.error, /files\.stat port/)
  // absolute path inside workspace is accepted, outside is refused
  assert.equal((await sp({ path: 'C:/work/a/a.ts' })).ok, true)
  assert.equal((await sp({ path: 'C:/work/a/../b/x.ts' })).ok, false)
  // dispatcher: ide.statPath is a headless capability (both mirrors), read-only safe set includes it
  assert.ok(DSH_HEADLESS_CAPABILITIES.has('ide.statPath'))
  assert.ok(HEADLESS_CAPABILITIES.has('ide.statPath'))
  assert.equal(decideMirror({ capability: 'ide.statPath', required: 'any' }, []).kind, 'headless')
  assert.equal(decideKernel({ capability: 'ide.statPath', required: 'any' }, []).kind, 'headless')
  assert.equal(decideKernel({ capability: 'ide.statPath', required: 'headless' }, []).kind, 'headless')
  console.log('OK ao17-p1 batch16 ide.statPath: headless file/folder/missing shapes; empty args → missing; workspace escape & .dshignore refused; absolute inside accepted; dispatcher routes to headless')
}

// --- P2 batch 21: windowless LSH diagnostics/format obey .dshignore (same rule dialect as statPath / renderer) ---
{
  let lshDiagCalls = 0, lshFormatCalls = 0, writes = 0
  const ignoreText = 'secret.txt\nbuild/\n*.json\n!keep.json\n'
  const files = {
    read: async (p) => (p.endsWith('/.dshignore') ? ignoreText : (p.endsWith('keep.json') ? '{"a":1}' : '{"b":2}')),
    write: async () => { writes++; return { ok: true } },
  }
  const lsh = {
    diagnostics: async (ws, p, text, ms) => { lshDiagCalls++; return { ok: true, items: [{ severity: 'error', message: 'x' }] } },
    format: async (ws, p, text, ms) => { lshFormatCalls++; return { ok: true, text: '{\n  "a": 1\n}' } },
  }
  const ix = createDshHeadlessExecutor({ runGit: git, lsh, files })
  const ixRun = (capability, path) => ix.execute({ id: 'ig', capability, args: { path }, target: { workspace: 'C:/work/a' } })
  const ig1 = await ixRun('ide.diagnostics', 'secret.txt'); assert.equal(ig1.ok, false); assert.match(ig1.error, /\.dshignore/)
  const ig2 = await ixRun('ide.diagnostics', 'build/out.ts'); assert.equal(ig2.ok, false); assert.match(ig2.error, /\.dshignore/)
  const ig3 = await ixRun('ide.format', 'secret.txt'); assert.equal(ig3.ok, false); assert.match(ig3.error, /\.dshignore/)
  const ig4 = await ixRun('ide.format', 'build/out.ts'); assert.equal(ig4.ok, false); assert.match(ig4.error, /\.dshignore/)
  assert.equal(lshDiagCalls, 0, 'ignored paths must not start a language server'); assert.equal(lshFormatCalls, 0); assert.equal(writes, 0, 'ignored paths must never be rewritten')
  // allowed: negated rule keep.json, and plain a.ts
  const ok1 = await ixRun('ide.diagnostics', 'keep.json'); assert.equal(ok1.ok, true); assert.equal(ok1.value.source, 'lsh')
  const ok2 = await ixRun('ide.format', 'a.ts'); assert.equal(ok2.ok, true); assert.equal(ok2.value.formatted, true); assert.equal(writes, 1)
  assert.equal(lshDiagCalls, 1); assert.equal(lshFormatCalls, 1)
  // wildcard *.json ignored except the negated keep.json
  const ig5 = await ixRun('ide.diagnostics', 'data.json'); assert.equal(ig5.ok, false); assert.match(ig5.error, /\.dshignore/)
  // workspace without a .dshignore file: read returns null for the rules → no refusal, normal LSH diagnostics
  let diagCalls3 = 0
  const noIgnore = createDshHeadlessExecutor({ runGit: git, files: { read: async (p) => (p.endsWith('/.dshignore') ? null : '{"a":1}'), write: async () => ({ ok: true }) }, lsh: { diagnostics: async () => { diagCalls3++; return { ok: true, items: [] } }, format: async () => ({ ok: true, text: null }) } })
  const nr = await noIgnore.execute({ id: 'nr', capability: 'ide.diagnostics', args: { path: 'a.ts' }, target: { workspace: 'C:/work/a' } })
  assert.equal(nr.ok, true); assert.equal(diagCalls3, 1)
  // static: the shared helper is used by diagnostics, format and statPath
  const src = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url), 'utf8')
  assert.equal((src.match(/await dshIgnored\(cwd, /g) || []).length, 4, 'LSH diagnostics+format+statPath all call dshIgnored; batch35 workspace scope filters cached items through it too')
  assert.equal((src.match(/async function dshIgnored\(/g) || []).length, 1)
  console.log('OK ao17-p2 batch21 LSH .dshignore: diagnostics/format refuse ignored paths (secret/build/*.json) without spawning LSH or writing; negated keep.json and a.ts allowed; no files.read → normal path; shared dshIgnored helper used by diagnostics, format and statPath')
}

// --- P1 batch 22: windowless searchView honours .dshignore (filters matches, count/fileCount exclude ignored) ---
{
  const match = (p, line, text) => JSON.stringify({ type: 'match', data: { path: { text: p }, line_number: line, lines: { text }, submatches: [{ start: 0, end: 3 }] } })
  const out = [match('./src/a.ts', 1, 'foo a\n'), match('./secret.txt', 2, 'foo secret\n'), match('./build/out.js', 3, 'foo build\n'), match('./logs/keep.log', 4, 'foo keep\n'), match('./src/b.ts', 5, 'foo b\n')].join('\n')
  const ruled = 'secret.txt\nbuild/\n*.log\n!keep.log\n'
  const files = { read: async (p) => (p.endsWith('/.dshignore') ? ruled : null), write: async () => ({ ok: true }) }
  const rg = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), files, runRg: async () => ({ stdout: out, code: 0 }) })
  const res = await rg.execute({ id: 'sf1', capability: 'ide.searchView', args: { query: 'foo' }, target: { workspace: 'C:/work/a' } })
  assert.equal(res.ok, true); assert.equal(res.value.open, true)
  assert.deepEqual(res.value.matches.map(m => m.path), ['src/a.ts', 'logs/keep.log', 'src/b.ts'], 'ignored paths excluded; negation keep.log retained')
  assert.equal(res.value.count, 3, 'count excludes ignored matches'); assert.equal(res.value.fileCount, 3, 'fileCount excludes ignored files')
  // no .dshignore file: every match is reported
  const rgClean = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), files: { read: async () => null, write: async () => ({ ok: true }) }, runRg: async () => ({ stdout: out, code: 0 }) })
  const res0 = await rgClean.execute({ id: 'sf2', capability: 'ide.searchView', args: { query: 'foo' }, target: { workspace: 'C:/work/a' } })
  assert.equal(res0.value.count, 5); assert.equal(res0.value.fileCount, 5)
  // no files port at all: plain rg behaviour unchanged (legacy probe args assertion still holds)
  const rgNoFiles = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), runRg: async () => ({ stdout: out, code: 0 }) })
  const res1 = await rgNoFiles.execute({ id: 'sf3', capability: 'ide.searchView', args: { query: 'foo' }, target: { workspace: 'C:/work/a' } })
  assert.equal(res1.value.count, 5)
  // limit applies after filtering: only non-ignored matches filled up to the limit
  const res2 = await rg.execute({ id: 'sf4', capability: 'ide.searchView', args: { query: 'foo', limit: 2 }, target: { workspace: 'C:/work/a' } })
  assert.equal(res2.value.matches.length, 2); assert.deepEqual(res2.value.matches.map(m => m.path), ['src/a.ts', 'logs/keep.log']); assert.equal(res2.value.count, 3)
  // static: searchView reads rules via ports.files.read and filters with isDshIgnoredByRules
  const coreSrc = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url), 'utf8')
  assert.match(coreSrc, /\.dshignore`\); if \(ignoreText !== null\) ignoreRules = parseDshIgnore\(ignoreText\)/)
  assert.match(coreSrc, /if \(ignoreRules\.length > 0 && isDshIgnoredByRules\(ignoreRules, path\)\) continue;/)
  console.log('OK ao17-p1 batch22 searchView .dshignore: matches/count/fileCount exclude ignored paths (negation kept); no ignore file or no files port → unchanged; limit applies after filtering')
}

// --- P1 batch 24: windowless ide.buffers snapshot is per-workspace (workspace key normalised; no cross-workspace leak) ---
{
  const core = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url).href)
  assert.equal(typeof core.normalizeDshBufferWorkspace, 'function')
  assert.equal(core.normalizeDshBufferWorkspace('C:\\Work\\A\\'), 'c:/work/a')
  assert.equal(core.normalizeDshBufferWorkspace('  c:/work/a/  '), 'c:/work/a')
  assert.equal(core.normalizeDshBufferWorkspace(undefined), ''); assert.equal(core.normalizeDshBufferWorkspace('   '), '')
  // merge: two workspaces kept apart; unknown workspace goes to the '' bucket; a later save replaces only its own bucket
  const abuf = [{ path: 'a.ts' }]; const bbuf = [{ path: 'b.ts' }, { path: 'b2.ts' }]
  let doc = core.mergeDshBuffersSnapshot(null, 'C:/work/a', { buffers: abuf })
  doc = core.mergeDshBuffersSnapshot(doc, 'C:/work/b/', { buffers: bbuf })
  doc = core.mergeDshBuffersSnapshot(doc, undefined, { buffers: [{ path: 'anon.ts' }] })
  assert.equal(doc.version, 2)
  assert.deepEqual(core.pickDshBuffersSnapshot(doc, 'c:/work/a'), abuf)
  assert.deepEqual(core.pickDshBuffersSnapshot(doc, 'C:\\WORK\\B\\'), bbuf)
  assert.deepEqual(core.pickDshBuffersSnapshot(doc, undefined), [{ path: 'anon.ts' }])
  assert.equal(core.pickDshBuffersSnapshot(doc, 'C:/work/other'), null, 'unknown workspace must not get another workspace snapshot')
  const doc2 = core.mergeDshBuffersSnapshot(doc, 'C:/work/a', { buffers: [{ path: 'a2.ts' }] })
  assert.deepEqual(core.pickDshBuffersSnapshot(doc2, 'C:/work/a'), [{ path: 'a2.ts' }]); assert.deepEqual(core.pickDshBuffersSnapshot(doc2, 'C:/work/b'), bbuf, 'saving a does not clobber b')
  // backwards compatibility: legacy array snapshot and legacy {buffers} snapshot map to the '' bucket only
  const legacy = core.normalizeDshBuffersSnapshot([{ path: 'old.ts' }])
  assert.deepEqual(core.pickDshBuffersSnapshot(legacy, undefined), [{ path: 'old.ts' }]); assert.equal(core.pickDshBuffersSnapshot(legacy, 'c:/work/a'), null)
  assert.deepEqual(core.pickDshBuffersSnapshot(core.normalizeDshBuffersSnapshot({ buffers: [{ path: 'o2.ts' }] }), ''), [{ path: 'o2.ts' }])
  // merge ignores a payload without a buffers list
  assert.deepEqual(core.pickDshBuffersSnapshot(core.mergeDshBuffersSnapshot(doc, 'c:/work/a', { nope: 1 }), 'C:/WORK/A'), abuf)
  // executor: buffers.read receives the job's workspace and only that workspace's list is returned (stale:true kept)
  const seen = []
  const exWs = createDshHeadlessExecutor({ runGit: git, buffers: { read: async (ws) => { seen.push(ws); return ws === 'C:/work/a' ? abuf : ws === 'C:/work/b' ? bbuf : null } } })
  const ba = await exWs.execute({ id: 'wb1', capability: 'ide.buffers', args: {}, target: { workspace: 'C:/work/a' } })
  assert.deepEqual(ba.value, { count: 1, buffers: abuf, stale: true, source: 'headless' }); assert.equal(seen[0], 'C:/work/a')
  const bb = await exWs.execute({ id: 'wb2', capability: 'ide.buffers', args: {}, target: { workspace: 'C:/work/b' } })
  assert.equal(bb.value.count, 2); assert.deepEqual(bb.value.buffers, bbuf)
  const bc = await exWs.execute({ id: 'wb3', capability: 'ide.buffers', args: {}, target: { workspace: 'C:/work/other' } })
  assert.deepEqual(bc.value, { count: 0, buffers: [], stale: true, source: 'headless' }, 'no cross-workspace leak')
  const bn = await exWs.execute({ id: 'wb4', capability: 'ide.buffers', args: {} })
  assert.equal(bn.value.count, 0); assert.equal(seen[3], undefined, 'no workspace target → undefined passed to port')
  // static wiring: main service asks the port for the job workspace and renderer tags its snapshot with the folder
  const mainSrc = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(mainSrc, /buffers: \{ read: \(workspace\?: string\) => this\.readBuffersSnapshot\(workspace\) \}/)
  assert.match(mainSrc, /buffers: \{ read: \(workspace\?: string\) => this\.readBuffersSnapshot\(workspace\) \}/)
  const contribSrc = fs.readFileSync(new URL('../../../packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts', import.meta.url), 'utf8')
  assert.match(contribSrc, /DSH_BUFFERS_SNAPSHOT_CHANNEL, \{ buffers: this\.collectBuffersSnapshot\(\), workspace: this\.workspace\.getWorkspace\(\)\.folders\[0\]\?\.uri\.fsPath \}/)
  console.log('OK ao17-p1 batch24 buffers snapshot per workspace: normalised keys, merge/pick isolation (namespaces + legacy "" bucket), executor passes job workspace, main port signature + renderer workspace tag')
}

// --- P2 batch 35: ide.diagnostics scope=workspace returns LSH cached diagnostics (plan 33 §7.3: no full scan) ---
{
  const sleep35 = (ms) => new Promise((r) => setTimeout(r, ms))
  let cacheCalls = 0
  const cachedItems = [
    { path: 'a.json', severity: 'error', message: 'Colon expected', startLine: 1, startColumn: 1, endLine: 1, endColumn: 2, source: 'json', code: null },
    { path: 'secret/keep.json', severity: 'warning', message: 'hidden', startLine: 1, startColumn: 1, endLine: 1, endColumn: 2, source: 'json', code: null },
    { path: 'b.json', severity: 'info', message: 'note', startLine: 1, startColumn: 1, endLine: 1, endColumn: 2, source: 'json', code: null },
  ]
  const files35 = { read: async (p) => (p.endsWith('/.dshignore') ? 'secret/' : p.endsWith('a.json') ? '{"a":1}' : null), write: async () => ({ ok: true }) }
  const ex35 = createDshHeadlessExecutor({ runGit: git, files: files35, lsh: {
    diagnostics: async () => ({ ok: true, items: [] }), format: async () => ({ ok: true, text: null }),
    cachedDiagnostics: (ws) => { cacheCalls++; return { ok: true, items: cachedItems } },
  } })
  const w35 = await ex35.execute({ id: 'w35', capability: 'ide.diagnostics', args: { scope: 'workspace' }, target: { workspace: 'C:/work/a' } })
  assert.equal(w35.ok, true, JSON.stringify(w35)); assert.equal(cacheCalls, 1, 'workspace scope asks the cache, not the language server')
  assert.equal(w35.value.scope, 'workspace'); assert.equal(w35.value.cached, true); assert.equal(w35.value.source, 'lsh')
  assert.equal(w35.value.count, 1, 'only error/warning and non-.dshignore items are counted: ' + JSON.stringify(w35.value))
  assert.equal(w35.value.items[0].path, 'a.json'); assert.equal(w35.value.items[0].message, 'Colon expected')
  // no cache port → typed no-language-service (never pretend success)
  const ex35b = createDshHeadlessExecutor({ runGit: git, files: files35, lsh: { diagnostics: async () => ({ ok: true, items: [] }), format: async () => ({ ok: true, text: null }) } })
  const w35b = await ex35b.execute({ id: 'w35b', capability: 'ide.diagnostics', args: { scope: 'workspace' }, target: { workspace: 'C:/work/a' } })
  assert.equal(w35b.ok, false); assert.match(w35b.error, /no-language-service: LSH diagnostics cache is not available/)
  // file scope still works and does not call the cache
  const f35 = await ex35.execute({ id: 'f35', capability: 'ide.diagnostics', args: { path: 'a.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(f35.ok, true); assert.equal(cacheCalls, 1, 'file scope does not touch the cache')
  // static: port + main wiring + workspace branch present
  const src35 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url), 'utf8')
  assert.match(src35, /if \(args\.scope === 'workspace'\) \{/)
  assert.match(src35, /cachedDiagnostics\?: \(workspace: string\) =>/)
  const main35 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main35, /cachedDiagnostics: \(workspace\) => this\.lshHost\(\)\.cachedDiagnostics\(workspace\)/)
  console.log('OK ao17-p2 batch35 diagnostics workspace scope: returns only the LSH cached diagnostics for that workspace (error/warning, .dshignore filtered, count/truncated/items/source lsh + scope workspace + cached true), no scan, missing cache port → typed no-language-service, file scope untouched')
}

// --- P2 batch 41: format write-back keeps BOM/EOL, atomic files.write, workspace/didChangeWatchedFiles (plan 33 §7.3) ---
{
  const mod41 = await import(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url).href)
  assert.equal(typeof mod41.applyDshFormatStyle, 'function', 'applyDshFormatStyle exported')
  // pure: BOM and CRLF restored from the source text
  assert.equal(mod41.applyDshFormatStyle('\uFEFF{\r\n"a":1\r\n}\r\n', '{\n  "a": 1\n}\n'), '\uFEFF{\r\n  "a": 1\r\n}\r\n')
  assert.equal(mod41.applyDshFormatStyle('{\n"a":1\n}\n', '{\r\n  "a": 1\r\n}\r\n'), '{\n  "a": 1\n}\n', 'LF source stays LF')
  assert.equal(mod41.applyDshFormatStyle('\uFEFF{\n"a":1\n}\n', '\uFEFF{\n  "a": 1\n}\n'), '\uFEFF{\n  "a": 1\n}\n', 'BOM already present is not doubled')
  assert.equal(mod41.applyDshFormatStyle('{\n"a":1\n}\n', '\uFEFF{\n  "a": 1\n}\n'), '{\n  "a": 1\n}\n', 'a BOM the source lacks is stripped')
  assert.equal(mod41.applyDshFormatStyle('const a=1;\n', ''), '', 'empty formatted text untouched')
  assert.equal(mod41.applyDshFormatStyle('', 'x'), 'x')
  // executor: original CRLF+BOM source, server returns LF without BOM -> write-back styled text; notify called once
  let wrote41 = null; const notified41 = []
  const files41 = { read: async (p2) => (p2.endsWith('bom.json') ? '\uFEFF{\r\n"a":1\r\n}\r\n' : null), write: async (p2, t) => { wrote41 = [p2, t]; return { ok: true } } }
  const lsh41 = { diagnostics: async () => ({ ok: true, items: [] }), format: async () => ({ ok: true, text: '{\n  "a": 1\n}\n' }), notifyWatchedFiles: (ws, changes) => { notified41.push([ws, changes]); return 1 } }
  const ex41 = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), lsh: lsh41, files: files41 })
  const f41 = await ex41.execute({ id: 'f41', capability: 'ide.format', args: { path: 'bom.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(f41.ok, true); assert.equal(f41.value.formatted, true)
  assert.equal(wrote41[0], 'C:/work/a/bom.json'); assert.equal(wrote41[1], '\uFEFF{\r\n  "a": 1\r\n}\r\n', 'written text keeps source BOM+CRLF')
  assert.equal(notified41.length, 1); assert.equal(notified41[0][0], 'C:/work/a')
  assert.deepEqual(notified41[0][1], [{ uri: 'file:///C:/work/a/bom.json', type: 2 }])
  // a port without notifyWatchedFiles is tolerated (old caller)
  const wrote41b = { v: null }; const ex41b = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), lsh: { diagnostics: async () => ({ ok: true, items: [] }), format: async () => ({ ok: true, text: 'x  \n' }) }, files: { read: async () => 'x\n', write: async (p2, t) => { wrote41b.v = t; return { ok: true } } } })
  const f41b = await ex41b.execute({ id: 'f41b', capability: 'ide.format', args: { path: 'b.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(f41b.ok, true); assert.equal(wrote41b.v, 'x  \n', 'old caller without notifyWatchedFiles still writes styled text')
  // no edits → no write, no notification
  const notified41c = []; const ex41c = createDshHeadlessExecutor({ runGit: async () => ({ stdout: '', code: 0 }), lsh: { diagnostics: async () => ({ ok: true, items: [] }), format: async () => ({ ok: true, text: null }), notifyWatchedFiles: (w, c) => { notified41c.push(1); return 1 } }, files: { read: async () => 'x', write: async () => ({ ok: true }) } })
  await ex41c.execute({ id: 'f41c', capability: 'ide.format', args: { path: 'c.json' }, target: { workspace: 'C:/work/a' } })
  assert.equal(notified41c.length, 0, 'no edits → no watched-files notification')
  // static: styled text goes to files.write; notify wired; atomic files.write in main; type present
  const src41 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts', import.meta.url), 'utf8')
  assert.match(src41, /const styled = applyDshFormatStyle\(text, res\.text\);/)
  assert.match(src41, /ports\.files\.write\(full, styled\)/)
  assert.match(src41, /ports\.lsh\.notifyWatchedFiles\?\.\(cwd, \[\{ uri: 'file:\/\/\/'/)
  assert.match(src41, /notifyWatchedFiles\?: \(workspace: string, changes: Array</)
  const main41 = fs.readFileSync(new URL('../../../packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts', import.meta.url), 'utf8')
  assert.match(main41, /rename\(temp, absolutePath\)/)
  assert.match(main41, /await unlink\(temp\)/)
  assert.match(main41, /notifyWatchedFiles: \(workspace, changes\) => this\.lshHost\(\)\.notifyWatchedFiles/)
  console.log('OK ao17-p2 batch41 format write-back: BOM+EOL restored from source, write gets styled text, workspace/didChangeWatchedFiles type2 sent once for the written uri, no-edit case silent; atomic temp+rename wiring in main')
}
