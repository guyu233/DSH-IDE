#!/usr/bin/env node
// AO stage-1 read-only measurement for the five B-level Rust candidates (31 §6.4 R-C1..R-C5).
// Writes only under .build/opt/ao-stage1/rust-candidates/. No product source is modified.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, cpSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, relative } from 'node:path'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { repoRoot, pluginRoot, DESKTOP, DSH_DIR, machineFingerprint } from './dsh-opt-env.mjs'

const outDir = join(repoRoot, '.build', 'opt', 'ao-stage1', 'rust-candidates')
mkdirSync(outDir, { recursive: true })
const stats = (xs) => { const s = [...xs].sort((a, b) => a - b); const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.floor((s.length - 1) * p)))]; return { n: s.length, minMs: +s[0].toFixed(4), medianMs: +q(0.5).toFixed(4), p95Ms: +q(0.95).toFixed(4), maxMs: +s[s.length - 1].toFixed(4), meanMs: +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(4) } }
const time = (fn) => { const t = performance.now(); const r = fn(); return { ms: performance.now() - t, result: r } }
async function timeAsync(fn) { const t = performance.now(); const r = await fn(); return { ms: performance.now() - t, result: r } }
const out = { schema: 1, kind: 'dsh-opt-ao-stage1-rust-candidates', recordedAt: new Date().toISOString(), method: 'scripts/dsh-opt-rust-candidates.mjs', machine: machineFingerprint(), deskTop: DESKTOP, candidates: {} }

// ---- R-C1 asar header + member read (packaged dist JS as shipped in Host) ----
try {
  const asar = await import(pathToFileURL(join(pluginRoot, 'dist', 'shared', 'asar.js')).href)
  const archive = join(DESKTOP, 'resources', 'app.asar')
  const headerSizes = []
  for (let i = 0; i < 120; i++) { const t = time(() => asar.readAsarHeader(archive)); if (!t.result) throw new Error('readAsarHeader returned null'); headerSizes.push(t.ms) }
  const members = [
    ['dsh', 'node_modules', '@deepseek-ai', 'dsh-subprocess', 'package.json'],
    ['dsh', 'node_modules', '@deepseek-ai', 'dsh-tools', 'package.json'],
    ['dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'package.json'],
    ['dsh', 'node_modules', '@deepseek-ai', 'schemastery', 'package.json'],
  ]
  const memberTimes = []; const memberBytes = []
  for (let round = 0; round < 30; round++) for (const m of members) { const t = time(() => asar.asarMember(archive, m)); if (t.result === null) throw new Error('asarMember null: ' + m.join('/')); memberTimes.push(t.ms); if (round === 0) memberBytes.push({ member: m.join('/'), bytes: Buffer.byteLength(t.result) }) }
  const oneCold = time(() => asar.readAsarHeader(archive)).ms
  const memberCold = time(() => asar.asarMember(archive, members[0])).ms
  out.candidates['R-C1'] = { archiveBytes: statSync(archive).size, coldFirstHeaderReadMs: +oneCold.toFixed(4), coldFirstMemberReadMs: +memberCold.toFixed(4), headerRead: stats(headerSizes), memberRead: stats(memberTimes), memberBytes, note: 'Each sample opens the archive with openSync+readSync and closes (no cache in shared/asar.ts). Warm loop = OS page cache hot; first call includes cold JIT/OS cache.' }
} catch (error) { out.candidates['R-C1'] = { error: String(error?.stack ?? error) } }

// ---- R-C2 fresh peer resolution/re-link + fingerprint-ish work (ensureHostPeers on fresh plugin roots) ----
try {
  const peersMod = await import(pathToFileURL(join(pluginRoot, 'dist', 'adapters', 'runtime', 'host-peers.js')).href)
  const rc2Dir = join(outDir, 'rc2'); mkdirSync(rc2Dir, { recursive: true })
  const rounds = []
  for (let i = 0; i < 5; i++) {
    const root = join(rc2Dir, 'fresh-' + (i + 1))
    if (existsSync(root)) { /* fresh names are unique per invocation timestamp below */ }
    const uniq = join(rc2Dir, 'fresh-' + Date.now() + '-' + i)
    mkdirSync(uniq, { recursive: true }); cpSync(join(pluginRoot, 'package.json'), join(uniq, 'package.json'))
    const env = { ...process.env, DSH_DESKTOP_DSH_DIR: DESKTOP }
    const t = await timeAsync(async () => peersMod.ensureHostPeers({ pluginRoot: uniq, env }))
    const t2 = await timeAsync(async () => peersMod.ensureHostPeers({ pluginRoot: uniq, env }))
    rounds.push({ freshMs: +t.ms.toFixed(4), warmSecondMs: +t2.ms.toFixed(4), freshOk: t.result?.ok === true, linked: t.result?.linked, warmActions: t2.result?.linked, error: t.result?.ok ? null : t.result?.error })
    if (i === 0) { const links = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); const st = statSync(p); if (e.isDirectory()) walk(p); else links.push({ rel: relative(uniq, p).split('\\').join('/'), bytes: st.size }) } }; const nm = join(uniq, 'node_modules'); if (existsSync(nm)) walk(nm); rounds[i].writtenFiles = links }
  }
  out.candidates['R-C2'] = { freshEnsureHostPeersMs: rounds.map((r) => r.freshMs), warmSecondMs: rounds.map((r) => r.warmSecondMs), statsFresh: stats(rounds.map((r) => r.freshMs)), statsWarm: stats(rounds.map((r) => r.warmSecondMs)), rounds, note: 'Fresh temp plugin roots in .build (package.json only); ensureHostPeers probes app.asar members, links/asar-reexport-shifts peers into temp node_modules and verifies require.resolve. No existing product links or Host files touched. Not included: SHA-256 content fingerprinting (not performed by Host apply).' }
} catch (error) { out.candidates['R-C2'] = { error: String(error?.stack ?? error) } }

// ---- R-C3 docpreview runtime inventory + upstream PDF backend evidence ----
try {
  const rt = join(pluginRoot, 'app', 'out', 'docpreview', 'runtime')
  const files = []
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else files.push({ rel: relative(rt, p).split('\\').join('/'), bytes: statSync(p).size }) } }
  walk(rt); files.sort((a, b) => b.bytes - a.bytes)
  const top = files.slice(0, 12)
  const dsh = join(repoRoot, '.build', 'dsh-source')
  const popplerSource = existsSync(join(dsh, 'packages', 'document', 'office-kit', 'src', 'poppler.ts')) ? readFileSync(join(dsh, 'packages', 'document', 'office-kit', 'src', 'poppler.ts'), 'utf8').slice(0, 1800) : null
  const officeIndexExcerpt = existsSync(join(dsh, 'packages', 'document', 'office-kit', 'src', 'index.ts')) ? readFileSync(join(dsh, 'packages', 'document', 'office-kit', 'src', 'index.ts'), 'utf8').split('\n').slice(98, 125).join('\n') : null
  // Installed native PDF/office helpers: list likely named files under unpacked resources.
  const unpacked = join(DESKTOP, 'resources', 'app.asar.unpacked')
  const nativeHelpers = []
  const scan = (d, depth) => { if (depth > 5) return; let es; try { es = readdirSync(d, { withFileTypes: true }) } catch { return } for (const e of es) { const p = join(d, e.name); if (/pdftoppm|pdftotext|pdfinfo|pdftocairo|soffice|libreoffice/i.test(e.name)) nativeHelpers.push({ name: e.name, bytes: e.isFile() ? statSync(p).size : null, dir: /\.(exe|dll)$/i.test(e.name) || e.name.toLowerCase() === 'libreoffice' || e.name === 'program' }); if (e.isDirectory()) scan(p, depth + 1) } }
  scan(unpacked, 0)
  out.candidates['R-C3'] = { runtimeDir: 'packages/host/app/out/docpreview/runtime', fileCount: files.length, totalBytes: files.reduce((a, f) => a + f.bytes, 0), topFiles: top, jsCssBytesByTop: files.filter((f) => /^[^/]+\.(js|mjs|css)$/.test(f.rel)).map((f) => ({ file: f.rel, bytes: f.bytes })), upstreamOfficeKitPdfEvidence: officeIndexExcerpt, upstreamPopplerSourceHead: popplerSource, installedNativeHelpers: nativeHelpers.slice(0, 30), previewRenderProfileAvailable: false, note: 'Size inventory only. No per-document parse/render CPU profile or long-task measurement was taken in AO stage 1; the existing docpreview audit is functional (11/11 rows ok). Renderer profile gap must be closed before any R-C3 promotion.' }
} catch (error) { out.candidates['R-C3'] = { error: String(error?.stack ?? error) } }

// ---- R-C4 engineering scan scripts timings (read-only checks) ----
try {
  const rc4Dir = join(outDir, 'rc4'); mkdirSync(rc4Dir, { recursive: true })
  const cases = [
    { id: 'workbench-boundary-scan', args: ['scripts/workbench-boundary-scan.mjs', '--json'], reps: 2 },
    { id: 'dsh-client-delta-check', args: ['scripts/dsh-client-delta.mjs', '--check'], reps: 2 },
    { id: 'verify-client-overlays', args: ['scripts/verify-client-overlays.mjs', '--source-only'], reps: 2 },
    { id: 'gen-ledgers-check', args: ['scripts/gen-ledgers.mjs', '--check'], reps: 2 },
    { id: 'dsh-orphan-audit', args: ['scripts/dsh-orphan-audit.mjs', '--json', '--out', join(rc4Dir, 'orphan-audit.json')], reps: 2 },
  ]
  const results = []
  for (const c of cases) {
    const samples = []; let lastExit = null; let bytesStdout = 0; let tail = ''
    for (let i = 0; i < c.reps; i++) {
      const t = performance.now(); const r = spawnSync(process.execPath, c.args, { cwd: repoRoot, encoding: 'utf8', windowsHide: true, timeout: 300000, maxBuffer: 64 * 1024 * 1024 })
      samples.push(+(performance.now() - t).toFixed(1)); lastExit = r.status; bytesStdout = Buffer.byteLength(r.stdout || ''); tail = ((r.stdout || '') + '\n' + (r.stderr || '')).trim().split('\n').slice(-3).join(' | ').slice(0, 500)
    }
    results.push({ id: c.id, args: c.args, samplesMs: samples, medianMs: samples[Math.floor(samples.length / 2)], exit: lastExit, stdoutBytes: bytesStdout, tail })
  }
  out.candidates['R-C4'] = { node: process.version, scripts: results, note: 'Each script run as its own Node process from repo root, warm FS, 2 wall-clock samples; includes Node startup + its own synchronous scan/hash work as implemented today. dsh-client-delta --check and verify-client-overlays --source-only are read/verify modes; orphan-audit writes only .build/opt/ao-stage1/rust-candidates/rc4/orphan-audit.json.' }
} catch (error) { out.candidates['R-C4'] = { error: String(error?.stack ?? error) } }

// ---- R-C5 string rewrite source size + micro-cost of shipped algorithm (pure JS path) ----
try {
  const srcPath = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshShell', 'electron-browser', 'dshTransportRewrite.ts')
  const src = readFileSync(srcPath, 'utf8')
  const lineCount = src.split('\n').length
  const exportsList = [...src.matchAll(/^export function ([A-Za-z0-9_]+)/gm)].map((m) => m[1])
  // Use TypeScript compiler if root devDependency exists to transpile this single file to JS in-memory, then import via data URL.
  let micro = null
  try {
    const ts = (await import('typescript')).default
    const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    // types are erased; the only value import is DSH_REMOTE_STREAM_MUX_PATH from dshConnectionRecovery; resolve the real constant from its source.
    const recSrc = readFileSync(join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', 'dshConnectionRecovery.ts'), 'utf8')
    const m = /export const DSH_REMOTE_STREAM_MUX_PATH = ['"]([^'"]+)['"]/.exec(recSrc)
    const constVal = m ? m[1] : '/remote.mux'
    const replaced = js.replace(/import\s*\{[^}]*\}\s*from\s*['"][^'"]*dshConnectionRecovery[^'"]*['"];?/, 'const DSH_REMOTE_STREAM_MUX_PATH = ' + JSON.stringify(constVal) + ';')
    const mod = await import('data:text/javascript;base64,' + Buffer.from(replaced).toString('base64'))
    const origin = 'http://127.0.0.1:43111'
    const routes = { exact: [{ path: '/api' }, { path: '/assets' }, { path: '/plugins' }, { path: '/dsh-ide' }], prefixes: [{ path: '/api' }, { path: '/assets' }, { path: '/plugins' }, { path: '/dsh-ide' }], upgrades: [{ path: '/remote.mux' }], fallback: false }
    const urls = Array.from({ length: 92 }, (_, i) => 'http://127.0.0.1:43111/plugins/??p' + (i % 20) + '.js&q=' + i)
    const N = 20000
    // warm
    for (let i = 0; i < 1000; i++) mod.rewriteDshFetchTarget(urls[i % urls.length], origin, routes)
    const t = performance.now(); let hits = 0
    for (let i = 0; i < N; i++) { const r = mod.rewriteDshFetchTarget(urls[i % urls.length], origin, routes); if (r) hits++ }
    const ms = performance.now() - t
    micro = { transpiledWithLocalTypescript: ts.version, n: N, urls: urls.length, totalMs: +ms.toFixed(3), usPerCall: +(ms * 1000 / N).toFixed(4), rewrites: hits, sourceUrlSizes: urls.slice(0, 3).map((u) => ({ length: u.length })) }
  } catch (error) { micro = { error: String(error?.stack ?? error) } }
  out.candidates['R-C5'] = { sourceFile: relative(repoRoot, srcPath).split('\\').join('/'), sourceBytes: Buffer.byteLength(src), sourceLines: lineCount, exportedFunctions: exportsList, microbenchmark: micro, note: 'Measures the pure rewriteDshFetchTarget URL classification/rewrite function on typical /plugins? URLs. Whole transport stack overhead (fetch, WebSocket, network) not measured. Use TS transpile in memory only; no source modified.' }
} catch (error) { out.candidates['R-C5'] = { error: String(error?.stack ?? error) } }

writeFileSync(join(outDir, 'rust-candidates.json'), JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out.candidates, null, 1).slice(0, 12000))
