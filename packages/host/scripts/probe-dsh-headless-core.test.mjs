#!/usr/bin/env node
/**
 * AO-17 P1 (model B) first batch — headless capability executor and dispatcher headless branch.
 * Pure logic (injected git port); no Electron.
 */
import assert from 'node:assert/strict'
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
assert.equal(r7.ok, false); assert.match(r7.error, /does not implement ide\.diagnostics/)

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
assert.equal(decideMirror({ capability: 'ide.diagnostics', required: 'any' }, []).code, 'no-window-for-capability')
// UI capability stays no-window
assert.equal(decideMirror({ capability: 'ide.openFile', required: 'any' }, []).code, 'no-window')
// kernel dispatcher mirrors the same fallback
const { decideDispatch: decideKernel, HEADLESS_CAPABILITIES } = await import('../src/kernel/capability/dispatcher.ts')
for (const cap of ['ide.scmStatus', 'ide.buffers', 'ide.searchView']) {
  assert.ok(HEADLESS_CAPABILITIES.has(cap))
  const d = decideKernel({ capability: cap, required: 'any' }, [])
  assert.equal(d.kind, 'headless'); assert.equal(d.reason, 'headless-fallback')
}
assert.equal(decideKernel({ capability: 'ide.diagnostics', required: 'any' }, []).code, 'no-window-for-capability')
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
