#!/usr/bin/env node
// AO stage-1 Host working-set attribution probe. Run with the Desktop Electron-as-Node binary:
//   $env:ELECTRON_RUN_AS_NODE='1'; & "<Desktop>\DeepSeek Harness.exe" --expose-gc scripts/dsh-opt-host-attribution.mjs --out .build/opt/ao-stage1/host-attribution.json
// Measures an isolated Node runtime baseline vs the same process after importing the packaged plugin entry (own dist JS graph).
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { repoRoot, pluginRoot, machineFingerprint, sleep } from './dsh-opt-env.mjs'

const argv = process.argv.slice(2)
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback }
const outPath = resolve(repoRoot, arg('--out', '.build/opt/ao-stage1/host-attribution.json'))
mkdirSync(dirname(outPath), { recursive: true })
const gc = typeof globalThis.gc === 'function' ? globalThis.gc : null
const snap = () => { if (gc) { try { gc() } catch { /* ignore */ } } const m = process.memoryUsage(); return { heapUsed: m.heapUsed, heapTotal: m.heapTotal, external: m.external, arrayBuffers: m.arrayBuffers, rss: m.rss } }
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]))
const moduleApi = process.getBuiltinModule('node:module')
const loaded = []
let hooks = false
try {
	if (moduleApi?.registerHooks) {
		moduleApi.registerHooks({
			load(url, context, nextLoad) {
				const result = nextLoad(url, context)
				try { const u = new URL(url); if (u.protocol === 'file:') { const p = u.pathname.replace(/^\/([A-Za-z]:)/, '$1'); loaded.push({ path: p.replaceAll('%20', ' '), bytes: result.source ? Buffer.byteLength(result.source) : null }) } } catch { /* non-file */ }
				return result
			},
		})
		hooks = true
	}
} catch (error) { hooks = false; var hookError = String(error?.message ?? error) }

const before = round(snap())
const beforeCpu = process.cpuUsage()
await sleep(250)
const t0 = performance.now()
const mod = await import(pathToFileURL(join(pluginRoot, 'dist', 'index.js')).href)
const loadMs = +(performance.now() - t0).toFixed(2)
await sleep(400)
const after = round(snap())
const cpu = process.cpuUsage(beforeCpu)

const ownDir = join(pluginRoot, 'dist')
const walk = (d, pred, out = []) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p, pred, out); else if (pred(p)) out.push(p) } return out }
const distFiles = walk(ownDir, (p) => /\.(js|mjs|cjs|json|node)$/.test(p))
const ownSizes = distFiles.map((p) => ({ rel: relative(pluginRoot, p).split('\\').join('/'), bytes: statSync(p).size })).filter((x) => !x.rel.startsWith('dist/') === false && !x.rel.includes('node_modules'))
const ownDistExclTgz = ownSizes; const ownDistJs = ownSizes.filter((x) => /\.(js|mjs|cjs)$/.test(x.rel))
const nativeDir = join(pluginRoot, 'native'); const nativeFiles = []
try { for (const e of readdirSync(nativeDir, { withFileTypes: true })) { const p = join(nativeDir, e.name); if (e.isFile() && /\.(node|dll|exe)$/i.test(e.name)) nativeFiles.push({ rel: relative(pluginRoot, p).split('\\').join('/'), bytes: statSync(p).size }); if (e.isDirectory() && e.name === 'packages') { for (const p2 of walk(p, (q) => /\.(node|dll|exe)$/i.test(q))) nativeFiles.push({ rel: relative(pluginRoot, p2).split('\\').join('/'), bytes: statSync(p2).size }) } } } catch { /* optional */ }
const ownLoaded = loaded.filter((x) => { const n = x.path.replaceAll('\\', '/').toLowerCase(); return n.includes('/dsh-ide/packages/host/dist/') || n.includes('/dsh-ide/packages/host/src/') })
const externalLoaded = loaded.filter((x) => !ownLoaded.includes(x)).map((x) => ({ rel: x.path.split(/[\\/]/).slice(-4).join('/').replace(/\.[cm]?js$/, ''), bytes: x.bytes }))
const report = {
	schema: 1, kind: 'dsh-opt-host-attribution', recordedAt: new Date().toISOString(), method: 'scripts/dsh-opt-host-attribution.mjs',
	execRuntime: { node: process.version, electron: process.versions.electron ?? null, execPath: process.execPath, electronRunAsNode: process.env.ELECTRON_RUN_AS_NODE === '1', exposedGc: !!gc },
	machine: machineFingerprint(),
	method_notes: [
		'Whole-process baseline: Electron-as-Node process after startup, before importing the plugin. It is NOT a live Host peer: the real Host additionally loads upstream DSH/Cordis/plugin runtime before this plugin entry.',
		'After import of packaged dist/index.js (module evaluation only; apply() not invoked): heapUsed/external/rss delta = attribution upper-bound of this plugin own JS graph under this runtime. Native addon .node files are NOT loaded by this probe; their on-disk bytes listed separately.',
		'working set (WS) is an OS process counter; memoryUsage rss is private-commit-visible working set proxy. Actual Host WS includes shared runtime pages + DSH runtime + native heap.',
	],
	before, after, delta: { heapUsed: after.heapUsed - before.heapUsed, heapTotal: after.heapTotal - before.heapTotal, external: after.external - before.external, arrayBuffers: after.arrayBuffers - before.arrayBuffers, rss: after.rss - before.rss },
	loadMs, cpuMicros: { user: cpu.user, system: cpu.system },
	hooksInstalled: hooks, hookError: typeof hookError === 'string' ? hookError : undefined,
	ownModulesLoadedCount: hooks ? ownLoaded.length : null,
	ownModulesLoadedBytes: hooks ? ownLoaded.reduce((a, x) => a + (x.bytes || 0), 0) : null,
	ownModulesLoadedSample: ownLoaded.slice(0, 90).map((x) => ({ rel: x.path.replaceAll('\\', '/').split('/').slice(-3).join('/'), bytes: x.bytes })),
	externalModulesLoadedCount: hooks ? externalLoaded.length : null,
	ownPackageOnDisk: { note: 'dist excluding the packed tgz; the tgz is a build artifact, not loaded', distJsFiles: ownDistJs.length, distJsBytes: ownDistJs.reduce((a, x) => a + x.bytes, 0), distJsonFiles: ownSizes.filter((x) => x.rel.endsWith('.json')).length, distJsonBytes: ownSizes.filter((x) => x.rel.endsWith('.json')).reduce((a, x) => a + x.bytes, 0), distNonTgzBytes: ownSizes.reduce((a, x) => a + x.bytes, 0) },
	nativeAddOnDisk: { files: nativeFiles, totalBytes: nativeFiles.reduce((a, x) => a + x.bytes, 0) },
	exportsLoaded: { name: mod.name, inject: mod.inject, hasApply: typeof mod.apply === 'function' },
}
writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2).slice(0, 9000))
process.exit(0)
