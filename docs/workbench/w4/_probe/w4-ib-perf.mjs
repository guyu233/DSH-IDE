// W4-INSPECT-B case: performance
// Must run with isolated DSH_HOME exported by caller.
// Cold import x3, apply timing/memory, tgz bytes + top-10 files,
// inbox hot path 10k, 1000x ask+complete heap trend.
import { performance } from 'node:perf_hooks'
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const PLUGIN = 'D:/DSH-IDE/dsh-ide-plugin'
const HOME = process.env.DSH_HOME
if (!HOME) { console.error('FATAL: DSH_HOME not set'); process.exit(2) }
const fileURL = pathToFileURL(join(PLUGIN, 'index.js')).href

const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)]
const ms = (t0) => Number((performance.now() - t0).toFixed(2))

// --- 1. cold import x3 in separate child processes ---
const coldTimes = []
const coldScript = `
import { performance } from 'node:perf_hooks'
const t0 = performance.now()
await import(${JSON.stringify(fileURL)})
console.log((performance.now() - t0).toFixed(3))
`
for (let i = 0; i < 3; i++) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', coldScript], {
    env: { ...process.env, DSH_HOME: HOME }, encoding: 'utf8', timeout: 30000,
  })
  const v = Number(r.stdout?.trim())
  coldTimes.push(Number.isFinite(v) ? v : -1)
}
console.log('COLD_IMPORT_MS=' + JSON.stringify(coldTimes))
console.log('COLD_IMPORT_MEDIAN_MS=' + median(coldTimes))

// --- 2. apply timing + memory (same process, rich ctx) ---
const allEffects = []
function makeScope() {
  const scope = {
    effect(fn, label) { const d = fn?.(); allEffects.push({ label, dispose: d }); return d },
    on() { return () => {} }, dispose() {},
  }
  return scope
}
function svcFor(names) {
  const svc = makeScope()
  const map = {
    webServer: { port: 0, on: () => () => {}, register: () => () => {}, readResource: async () => new Response() },
    connection: { on: () => () => {}, createPeer: () => ({ id: 'ib-peer', signal: new AbortController().signal, dispose: async () => {} }), authentication: { register: () => () => {} } },
    'connection.authentication': { register: () => () => {} },
    remoteAccess: { registerPolicy: () => () => {} },
    typert: { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] },
    sessions: { list: () => [] }, workspaceRegistry: { list: () => [] },
    tools: { register: () => () => {} }, systemPrompt: { context: () => () => {} },
  }
  for (const n of names) if (map[n]) svc[n] = map[n]
  return svc
}
const ctx = {
  effect(fn, label) { const d = fn?.(); allEffects.push({ label, dispose: d }); return d },
  inject(names, cb) { cb(svcFor(names)); return () => {} },
  get(name) { return svcFor([name])[name] }, on() { return () => {} },
}
const mod = await import(fileURL)
if (global.gc) global.gc()
const m0 = process.memoryUsage()
const t0 = performance.now()
mod.apply(ctx, {})
const applyMs = ms(t0)
const m1 = process.memoryUsage()
console.log('APPLY_MS=' + applyMs)
console.log('APPLY_MEM_BEFORE=' + JSON.stringify({ heapUsed: m0.heapUsed, heapTotal: m0.heapTotal, rss: m0.rss, external: m0.external }))
console.log('APPLY_MEM_AFTER=' + JSON.stringify({ heapUsed: m1.heapUsed, heapTotal: m1.heapTotal, rss: m1.rss, external: m1.external }))
console.log('APPLY_HEAPUSED_DELTA=' + (m1.heapUsed - m0.heapUsed))

// --- 3. tgz bytes + top-10 files by uncompressed size (manual gzip+tar header parse) ---
import { gunzipSync } from 'node:zlib'
const distDir = join(PLUGIN, 'dist')
const tgzFiles = readdirSync(distDir).filter(n => n.endsWith('.tgz'))
for (const f of tgzFiles) {
  const p = join(distDir, f)
  const packed = statSync(p).size
  const raw = gunzipSync(readFileSync(p))
  const entries = []
  let off = 0
  while (off + 512 <= raw.length) {
    const header = raw.subarray(off, off + 512)
    if (header.every(b => b === 0)) break
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '')
    const sizeStr = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim()
    const size = parseInt(sizeStr, 8) || 0
    if (name) entries.push({ name, size })
    off += 512 + Math.ceil(size / 512) * 512
  }
  const unpackedTotal = entries.reduce((s, e) => s + e.size, 0)
  console.log(`TGZ=${f} BYTES=${packed} UNCOMPRESSED_TOTAL=${unpackedTotal} ENTRIES=${entries.length}`)
  console.log('TGZ_TOP10=' + JSON.stringify(entries.sort((a, b) => b.size - a.size).slice(0, 10)))
}

// --- 4. inbox hot path: 10k ask+take+complete, and 10k bare take ---
const { createInbox } = await import(`${pathToFileURL(PLUGIN).href}/agent/inbox.mjs`)
const inbox = createInbox({ noTakerGraceMs: 60000, askTimeoutMs: 60000, pollTimeoutMs: 60000 })

// 10k ask+take+complete: queue an ask, take it, complete it, await result.
const N = 10000
const tAsk = performance.now()
for (let i = 0; i < N; i++) {
  const p = inbox.ask('bench', { i })
  const job = await inbox.take(1)
  if (!job) throw new Error('take returned null at i=' + i)
  inbox.complete({ id: job.id, ok: true, value: i })
  await p
}
const askMs = ms(tAsk)
console.log('HOT_ASK_TAKE_COMPLETE_10K_MS=' + askMs)
console.log('HOT_ASK_TAKE_COMPLETE_PER_OP_US=' + Number((askMs * 1000 / N).toFixed(2)))

// 10k bare take with pending job preloaded (measures take() only).
const tTake = performance.now()
for (let i = 0; i < N; i++) {
  const p = inbox.ask('bench2', { i })
  const job = await inbox.take(1)
  if (!job) throw new Error('take2 null')
  inbox.complete({ id: job.id, ok: true, value: null })
  void p.catch(() => {})
}
const takeMs = ms(tTake)
console.log('HOT_TAKE_ONLY_10K_MS=' + takeMs)
console.log('HOT_TAKE_ONLY_PER_OP_US=' + Number((takeMs * 1000 / N).toFixed(2)))
console.log('INBOX_SNAPSHOT=' + JSON.stringify(inbox.snapshot()))

// --- 5. 1000x ask+complete heap trend ---
inbox.dispose()
const inbox2 = createInbox({ noTakerGraceMs: 30000, askTimeoutMs: 30000 })
if (global.gc) global.gc()
const trend = []
const tTrend0 = performance.now()
for (let i = 0; i < 1000; i++) {
  const p = inbox2.ask('trend', { i })
  const job = await inbox2.take(1)
  inbox2.complete({ id: job.id, ok: true, value: i })
  await p
  if ((i + 1) % 200 === 0) {
    const mu = process.memoryUsage()
    trend.push({ n: i + 1, heapUsed: mu.heapUsed, rss: mu.rss })
  }
}
const trendMs = ms(tTrend0)
console.log('TREND_1000_MS=' + trendMs)
console.log('TREND_SAMPLES=' + JSON.stringify(trend))
console.log('TREND_HEAP_GROWTH=' + (trend.length >= 2 ? trend[trend.length - 1].heapUsed - trend[0].heapUsed : 'n/a'))
inbox2.dispose()

// dispose all apply effects
for (const e of [...allEffects].reverse()) { try { if (typeof e.dispose === 'function') e.dispose() } catch {} }
