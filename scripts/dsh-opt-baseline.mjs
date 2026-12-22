#!/usr/bin/env node
/**
 * Overall-optimization baseline aggregator (OO-2; docs/方案/23-整体优化方案.md §3).
 *
 * Six groups: size / latency+interaction / resource / quality-regression / token+context / build+engineering.
 * Reads the measurements produced by the sibling scripts (dsh-opt-connected.mjs, dsh-opt-cdp-audits.mjs,
 * dsh-opt-gates.mjs) and computes size + token metrics itself. Machine fingerprint and the exact
 * commands are stored with the numbers.
 *
 * Usage:
 *   node scripts/dsh-opt-baseline.mjs [--label stage1-baseline] [--build] [--record] [--out <path>]
 *   --record  write the long-term baseline to scripts/dsh-opt-baseline.recorded.json (+ .build/opt/baseline/)
 *   --build   measure the build chain wall times first (gulp min / stage / build-plugin / dsh:quality)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { repoRoot, pluginRoot, appDir, machineFingerprint } from './dsh-opt-env.mjs'

const argv = process.argv.slice(2)
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback }
const has = (name) => argv.includes(name)
const label = arg('--label', 'stage1-baseline')
const record = has('--record')
const runBuild = has('--build')
const outPath = resolve(repoRoot, arg('--out', `.build/opt/baseline/${label}.json`))
const recordedPath = join(repoRoot, 'scripts', 'dsh-opt-baseline.recorded.json')
const connectedPath = resolve(repoRoot, arg('--connected', '.build/opt/connected/report.json'))
const cdpPath = resolve(repoRoot, arg('--cdp', '.build/opt/cdp/report.json'))
const gatesDir = join(repoRoot, '.build', 'opt', 'gates', label)
const buildTimingsPath = join(repoRoot, '.build', 'opt', 'build', 'timings.json')

const HEURISTIC_CHARS_PER_TOKEN = 4 // DSH token-meter estimate.ts CHARS_PER_TOKEN
const heuristicTokens = (chars) => Math.ceil(chars / HEURISTIC_CHARS_PER_TOKEN)

function walkBytes(root) {
	if (!existsSync(root)) return 0
	let total = 0; const stack = [root]
	while (stack.length) {
		const cur = stack.pop()
		let entries; try { entries = readdirSync(cur, { withFileTypes: true }) } catch { continue }
		for (const ent of entries) {
			const p = join(cur, ent.name)
			if (ent.isDirectory()) stack.push(p)
			else if (ent.isFile()) { try { total += statSync(p).size } catch { /* ignore */ } }
		}
	}
	return total
}

async function sizeGroup() {
	const tgzDir = join(pluginRoot, 'dist')
	const tgzName = existsSync(tgzDir) ? readdirSync(tgzDir).find((n) => /^dsh-ide-.*\.tgz$/.test(n)) : undefined
	let tgz = null
	if (tgzName) {
		const p = join(tgzDir, tgzName)
		const bytes = statSync(p).size
		let files = null, unpacked = null
		try {
			const tar = await import('tar')
			let n = 0, total = 0
			await tar.list({ file: p, strict: true, onReadEntry: (entry) => { n += 1; total += Number(entry.size ?? 0) } })
			files = n; unpacked = total
		} catch (error) { tgz = { name: tgzName, bytes, error: String(error?.message ?? error) } }
		if (!tgz) tgz = { name: tgzName, bytes, files, unpackedBytes: unpacked }
	}
	const manifest = JSON.parse(readFileSync(join(repoRoot, 'dsh', 'client', 'lib-manifest.json'), 'utf8'))
	let inTreeLibBytes = 0; const perPackage = {}
	for (const name of manifest.packages) { const b = walkBytes(join(repoRoot, 'dsh', 'client', name, 'lib')); perPackage[name] = b; inTreeLibBytes += b }
	const asarPath = join(appDir, 'node_modules.asar')
	return {
		tgz, stagedAppBytes: walkBytes(appDir),
		asarBytes: existsSync(asarPath) ? statSync(asarPath).size : null,
		asarUnpackedBytes: walkBytes(join(appDir, 'node_modules.asar.unpacked')),
		inTreePackages: manifest.packages.length, inTreeLibBytes, inTreeLibByPackage: perPackage,
		dshClientBytes: walkBytes(join(repoRoot, 'dsh', 'client')),
		extensionsBytes: walkBytes(join(appDir, 'extensions')),
		appOutBytes: walkBytes(join(appDir, 'out')),
		appDshClientBytes: walkBytes(join(appDir, 'dsh', 'client')),
	}
}

async function tokenGroup(connected) {
	const acMod = await import(pathToFileURL(join(pluginRoot, 'src', 'adapters', 'dsh-channel', 'auto-context.ts')).href)
	const format = acMod.formatContextSnapshot
	const typical = {
		activeFile: 'packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts',
		cursor: { line: 76, column: 18 },
		selection: { startLine: 76, startColumn: 1, endLine: 90, endColumn: 2 },
		openEditors: [
			'packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts',
			'packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts',
			'packages/host/src/adapters/dsh-channel/auto-context.ts',
			'packages/host/src/adapters/dsh-channel/agent-tools.ts',
			'scripts/dsh-opt-baseline.mjs',
		],
		folders: [{ path: 'd:\\DSH-IDE' }],
	}
	const widest = { activeFile: 'a'.repeat(200), lastEditedPath: 'b'.repeat(200), selection: { startLine: 1, startColumn: 2, endLine: 3, endColumn: 4 }, openEditors: Array.from({ length: 8 }, () => 'e'.repeat(120)), folders: Array.from({ length: 4 }, () => 'f'.repeat(120)) }
	const defaultSnap = { folders: [{ name: 'DSH-IDE', path: 'd:\\DSH-IDE' }], openEditors: [] }
	const fmt = (snap) => { const text = format(snap); return { chars: text.length, heuristicTokens: heuristicTokens(text.length) } }
	const snapshots = { defaultNoDocument: fmt(defaultSnap), typical: fmt(typical), widestLegal: fmt(widest) }
	// Model-facing declarations: registerIdeTools against an identity defineTool to capture the real definitions.
	const atMod = await import(pathToFileURL(join(pluginRoot, 'src', 'adapters', 'dsh-channel', 'agent-tools.ts')).href)
	const defs = []
	const dispose = atMod.registerIdeTools({ register: (d) => { defs.push(d); return () => {} } }, null, { defineTool: (d) => d })
	const declarationJson = JSON.stringify(defs)
	const hostToolDeclarations = { count: defs.length, names: defs.map((d) => d.name), chars: declarationJson.length, heuristicTokens: heuristicTokens(declarationJson.length), perTool: defs.map((d) => ({ name: d.name, chars: JSON.stringify(d).length, heuristicTokens: heuristicTokens(JSON.stringify(d).length) })) }
	try { dispose() } catch { /* ignore */ }
	const live = connected?.samples?.[0]?.editorContext ?? null
	const liveValue = live && live.available ? live.value : null
	const liveFormatted = liveValue ? format(liveValue) : ''
	return {
		caliber: 'heuristic tokens = ceil(chars / 4) (DSH token-meter estimate.ts CHARS_PER_TOKEN); exact chars recorded for reproducibility',
		autoContextPerUserMessage: snapshots,
		ideCapModelDeclarations: { count: 0, heuristicTokens: 0, note: 'fixed 11-name IDE-CAP set stays on inbox capability handlers, never in the shared model tools registry (R8 / DEF-34)' },
		hostToolDeclarations,
		firstAttachAuxiliary: { bootPayloadChars: connected?.samples?.[0]?.bootPayloadChars ?? null, liveEditorContext: liveValue ? { chars: JSON.stringify(liveValue).length, heuristicTokens: heuristicTokens(JSON.stringify(liveValue).length), formattedChars: liveFormatted.length, formattedHeuristicTokens: heuristicTokens(liveFormatted.length), value: liveValue } : null },
	}
}

function readJson(p) { try { return JSON.parse(readFileSync(p, 'utf8')) } catch { return null } }

function buildGroup() {
	if (runBuild) {
		mkdirSync(dirname(buildTimingsPath), { recursive: true })
		const steps = [
			{ name: 'gulp vscode-win32-x64-min', cmd: process.execPath, args: ['--experimental-strip-types', '--max-old-space-size=8192', './node_modules/gulp/bin/gulp.js', 'vscode-win32-x64-min'] },
			{ name: 'stage slim app', cmd: process.execPath, args: ['scripts/dsh-stage-slim-app.mjs'] },
			{ name: 'build-plugin', cmd: process.execPath, args: ['packages/host/scripts/build-host.mjs'] , next: { cmd: process.execPath, args: ['packages/host/scripts/build-plugin.mjs'] } },
			{ name: 'dsh:quality', cmd: process.execPath, args: ['scripts/gen-peer-paths.mjs', '--check'] , chain: [['scripts/gen-peer-paths.mjs', '--check'], ['packages/host/scripts/build-catalog-client.mjs'], ['scripts/gen-ledgers.mjs'], ['scripts/dsh-quality.mjs']] },
		]
		const results = []
		const runOne = (name, cmd, args) => { const t = Date.now(); const r = spawnSync(cmd, args, { cwd: repoRoot, stdio: 'inherit', env: process.env }); return { name, ms: Date.now() - t, exit: r.status ?? 1 } }
		for (const step of steps) {
			if (step.chain) { let total = 0; let exit = 0; for (const [s, ...rest] of step.chain) { const r = runOne(s, process.execPath, [s, ...rest]); total += r.ms; exit = r.exit; if (exit !== 0) break } results.push({ name: step.name, ms: total, exit }) }
			else if (step.next) { const a = runOne('build-host', step.cmd, step.args); const b = runOne('build-plugin.mjs', step.next.cmd, step.next.args); results.push({ name: step.name, ms: a.ms + b.ms, exit: a.exit || b.exit, parts: [a, b] }) }
			else results.push(runOne(step.name, step.cmd, step.args))
		}
		writeFileSync(buildTimingsPath, JSON.stringify({ at: new Date().toISOString(), machine: machineFingerprint(), steps: results }, null, 2) + '\n')
	}
	const timings = readJson(buildTimingsPath)
	return timings ? { measuredAt: timings.at, machine: timings.machine, steps: timings.steps, totalMs: timings.steps.reduce((n, s) => n + (s.ms ?? 0), 0) } : null
}

async function main() {
	const connected = readJson(connectedPath)
	const cdp = readJson(cdpPath)
	const gates = readJson(join(gatesDir, 'gates-summary.json'))
	const qualityLog = existsSync(join(gatesDir, 'dsh-quality.log')) ? readFileSync(join(gatesDir, 'dsh-quality.log'), 'utf8') : ''
	const mOffline = /(\d+) offline probes passed/.exec(qualityLog); const mWorkbench = /(\d+) workbench probes passed/.exec(qualityLog)
	const git = (args) => { const r = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' }); return (r.stdout || '').trim() }
	const report = {
		schema: 1, kind: 'dsh-opt-baseline', label, recordedAt: new Date().toISOString(),
		machine: machineFingerprint(),
		repo: { head: git(['rev-parse', 'HEAD']), branch: git(['rev-parse', '--abbrev-ref', 'HEAD']), dirty: git(['status', '--porcelain']).length > 0 },
		commands: {
			connected: `$env:ELECTRON_RUN_AS_NODE='1'; & "<Desktop>\\DeepSeek Harness.exe" scripts/dsh-opt-connected.mjs --runs 3 --idle-seconds 5 --settle-seconds 8 --drift-seconds 120 --drift-runs 1 --multi-window --out .build/opt/connected/report.json`,
			cdp: `$env:ELECTRON_RUN_AS_NODE='1'; & "<Desktop>\\DeepSeek Harness.exe" scripts/dsh-opt-cdp-audits.mjs`,
			gates: `node scripts/dsh-opt-gates.mjs ${label}`,
			build: `node scripts/dsh-opt-baseline.mjs --build --record --label ${label}`,
			baseline: `node scripts/dsh-opt-baseline.mjs --record --label ${label}`,
		},
		groups: {},
	}
	report.groups.size = await sizeGroup()
	report.groups.latency = connected ? { source: connectedPath.replace(repoRoot + '\\', '').replace(repoRoot + '/', ''), runs: connected.runs, windowReadyMs: connected.medians?.windowReadyMs, dshUsableMs: connected.medians?.dshUsableMs, cdp: cdp ? { ok: cdp.ok, audits: (cdp.audits ?? []).map((a) => ({ name: a.name, exit: a.exit })), windowReadyMs: cdp.windowReadyMs ?? null, dshUsableMs: cdp.dshUsableMs ?? null } : null } : null
	report.groups.resource = connected ? { runs: connected.runs, ideProcessCount: connected.medians?.ideProcessCount, hostProcessCount: connected.medians?.hostProcessCount, ideWorkingSetBytes: connected.medians?.ideWorkingSetBytes, hostWorkingSetBytes: connected.medians?.hostWorkingSetBytes, ideHandles: connected.medians?.ideHandles, hostHandles: connected.medians?.hostHandles, idleCpuPercentOfOneCore: connected.medians?.idleCpuPercentOfOneCore, hostIdleCpuPercentOfOneCore: connected.medians?.hostIdleCpuPercentOfOneCore, ideIdleWorkingSetBytes: connected.medians?.ideIdleWorkingSetBytes, hostIdleWorkingSetBytes: connected.medians?.hostIdleWorkingSetBytes,
		// AO-2 whole-stack (real Desktop host app tree + Host peer + IDE; PID-deduped).
		whole: connected.medians?.wholeProcessCount != null ? {
			desktopAppProcessCount: connected.medians?.desktopAppProcessCount, desktopAppWorkingSetBytes: connected.medians?.desktopAppWorkingSetBytes, desktopAppHandles: connected.medians?.desktopAppHandles, desktopAppIdleCpuPercentOfOneCore: connected.medians?.desktopAppIdleCpuPercentOfOneCore, desktopAppRoots: connected.medians?.desktopAppRoots ?? [],
			wholeProcessCount: connected.medians?.wholeProcessCount, wholeWorkingSetBytes: connected.medians?.wholeWorkingSetBytes, wholeHandles: connected.medians?.wholeHandles, wholeIdleCpuPercentOfOneCore: connected.medians?.wholeIdleCpuPercentOfOneCore,
			productEstimateProcessCount: connected.medians?.wholeProductEstimateProcessCount, productEstimateWorkingSetBytes: connected.medians?.wholeProductEstimateWorkingSetBytes, productEstimateHandles: connected.medians?.wholeProductEstimateHandles,
			caliber: 'whole = ide tree + isolated Host peer tree + real Desktop host app tree (live run); productEstimate = ide + desktopApp (real product embeds Host in Desktop tree)',
		} : null,
		drift: connected.samples?.[0]?.drift?.summary ?? null, multiWindow: connected.samples?.[connected.samples.length - 1]?.multiWindow ?? null } : null
	report.groups.quality = gates ? { label, total: gates.results.length, green: gates.results.filter((r) => r.exit === 0).length, totalMs: gates.results.reduce((n, r) => n + (r.ms ?? 0), 0), offlineProbes: mOffline ? Number(mOffline[1]) : null, workbenchProbes: mWorkbench ? Number(mWorkbench[1]) : null, gates: gates.results.map((r) => ({ name: r.name, exit: r.exit, ms: r.ms })) } : null
	report.groups.token = await tokenGroup(connected)
	report.groups.build = buildGroup()
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
	if (record) {
		mkdirSync(join(repoRoot, '.build', 'opt', 'baseline'), { recursive: true })
		writeFileSync(recordedPath, JSON.stringify(report, null, 2) + '\n')
		writeFileSync(join(repoRoot, '.build', 'opt', 'baseline', 'baseline.json'), JSON.stringify(report, null, 2) + '\n')
	}
	const s = report.groups.size, l = report.groups.latency, r = report.groups.resource, q = report.groups.quality, t = report.groups.token, b = report.groups.build
	console.log('== SIZE =='); console.log(JSON.stringify({ tgz: s.tgz, stagedAppBytes: s.stagedAppBytes, asarBytes: s.asarBytes, inTreeLibBytes: s.inTreeLibBytes, dshClientBytes: s.dshClientBytes, extensionsBytes: s.extensionsBytes, inTreePackages: s.inTreePackages }))
	console.log('== LATENCY =='); console.log(JSON.stringify(l))
	console.log('== RESOURCE =='); console.log(JSON.stringify(r))
	console.log('== QUALITY =='); console.log(JSON.stringify({ total: q?.total, green: q?.green, totalMs: q?.totalMs, offlineProbes: q?.offlineProbes, workbenchProbes: q?.workbenchProbes }))
	console.log('== TOKEN =='); console.log(JSON.stringify({ snapshots: t.autoContextPerUserMessage, hostToolDeclarations: { count: t.hostToolDeclarations.count, names: t.hostToolDeclarations.names, chars: t.hostToolDeclarations.chars, heuristicTokens: t.hostToolDeclarations.heuristicTokens }, ideCap: t.ideCapModelDeclarations.count, firstAttachAuxiliary: { bootChars: t.firstAttachAuxiliary.bootPayloadChars?.boot ?? null } }))
	console.log('== BUILD =='); console.log(JSON.stringify(b?.steps?.map((x) => ({ name: x.name, ms: x.ms, exit: x.exit })) ?? null))
	if (record) console.log(`recorded ${recordedPath}`)
	console.log(`wrote ${outPath}`)
}
main().catch((error) => { console.error(error); process.exit(1) })
