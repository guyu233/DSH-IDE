#!/usr/bin/env node
/**
 * Shared isolated-environment helpers for the overall-optimization measurement
 * scripts (connected perf, CDP audits). Promoted from .build/wave5 runners in
 * stage 1 of docs/方案/23-整体优化方案.md; every path is repo-relative or
 * derived from the installed DeepSeek Harness Desktop location.
 */
import { existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync, fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { homedir, cpus, totalmem, release, type } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
export const pluginRoot = join(repoRoot, 'packages', 'host')
export const appDir = join(pluginRoot, 'app')
/** Captured at import time: later run-env overrides change homedir(). */
export const DESKTOP = process.env.DSH_OPT_DESKTOP || join(homedir(), 'AppData', 'Local', 'Programs', 'DeepSeek Harness')
export const EXE = join(DESKTOP, 'DeepSeek Harness.exe')
export const HOST_ENTRY = join(DESKTOP, 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'index.js')
export const DSH_DIR = join(DESKTOP, 'resources', 'app.asar', 'dsh')
export const INSTALL_ANCHOR = join(DSH_DIR, 'package.json')
export const PRIMARY = join(DESKTOP, 'resources', 'runtime', 'primary-runtime')
export const PNPM = join(PRIMARY, 'dependencies', 'pnpm', 'bin', 'pnpm.mjs')
export const BIN = join(DESKTOP, 'resources', 'runtime', 'bin')
export const FRAME = join(DESKTOP, 'resources', 'app.asar.unpacked', 'lib', 'native', 'win32-x64', 'frame-forwarding.node')

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export function median(values) {
	const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b)
	if (nums.length === 0) return null
	const mid = Math.floor(nums.length / 2)
	return nums.length % 2 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2)
}
export function machineFingerprint() {
	return { os: `${type()} ${release()}`, arch: process.arch, cpuModel: cpus()[0]?.model, cpuCount: cpus().length, totalMemMB: Math.round(totalmem() / 1048576), node: process.version }
}
export function psJson(script) {
	const r = spawnSync('pwsh', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true })
	if (r.status !== 0) return null
	try { return JSON.parse((r.stdout || 'null').trim() || 'null') } catch { return null }
}
export function psTable(pids) {
	if (!pids.length) return new Map()
	const filter = pids.map((p) => `$_.Id -eq ${p}`).join(' -or ')
	const rows = psJson(`Get-Process | Where-Object { ${filter} } | Select-Object Id,HandleCount,WorkingSet64,CPU | ConvertTo-Json -Compress`)
	const arr = Array.isArray(rows) ? rows : rows ? [rows] : []
	return new Map(arr.map((r) => [Number(r.Id), r]))
}
export async function observeTree(pid) {
	try {
		const mod = await import('file:///' + join(repoRoot, 'packages', 'host', 'src', 'adapters', 'runtime', 'process-control.ts').replaceAll('\\', '/'))
		return await mod.observeProcessTree(pid)
	} catch (error) { console.error('observeProcessTree error:', error?.message ?? error); return [] }
}
export async function treeMetrics(pid) {
	const rows = await observeTree(pid)
	const table = psTable(rows.map((r) => r.pid))
	let ws = 0, handles = 0, missing = 0
	for (const row of rows) {
		const ps = table.get(row.pid)
		if (!ps) { missing += 1; continue }
		ws += Number(ps.WorkingSet64 ?? 0)
		handles += Number(ps.HandleCount ?? 0)
	}
	return { count: rows.length, workingSetBytes: ws, handles, missing, rows: rows.map((r) => ({ pid: r.pid, name: r.name, memory: r.memory ?? null })) }
}
export async function idleCpu(pid, seconds) {
	const rows = await observeTree(pid)
	const a = psTable(rows.map((r) => r.pid)); const tA = Date.now()
	await sleep(seconds * 1000)
	const b = psTable(rows.map((r) => r.pid)); const elapsed = (Date.now() - tA) / 1000
	let delta = 0
	for (const [p, rb] of b) { const ra = a.get(p); if (ra && typeof rb.CPU === 'number' && typeof ra.CPU === 'number') delta += rb.CPU - ra.CPU }
	return { percentOfOneCore: elapsed > 0 ? Math.round(delta / elapsed * 10000) / 100 : null, windowSeconds: elapsed }
}
/** Idle CPU for an explicit pid set (whole-stack sample; AO-2). */
export async function idleCpuPids(pids, seconds) {
	if (!pids.length) return { percentOfOneCore: 0, windowSeconds: 0 }
	const a = psTable(pids); const tA = Date.now()
	await sleep(seconds * 1000)
	const b = psTable(pids); const elapsed = (Date.now() - tA) / 1000
	let delta = 0
	for (const [p, rb] of b) { const ra = a.get(p); if (ra && typeof rb.CPU === 'number' && typeof ra.CPU === 'number') delta += rb.CPU - ra.CPU }
	return { percentOfOneCore: elapsed > 0 ? Math.round(delta / elapsed * 10000) / 100 : null, windowSeconds: elapsed }
}

// ---------- Whole-stack DSH-IDE (AO-2): real Desktop host app + Host plugin + IDE ----------
/** Desktop app image name as Get-Process reports it (no .exe). */
export const DESKTOP_IMAGE_NAME = 'DeepSeek Harness'
/** One-shot snapshot of every Windows process: id / parent / image / working set / handles / cpu. */
export function listAllProcesses() {
	const script = [
		'$parents = @{};',
		'Get-CimInstance Win32_Process | ForEach-Object { $parents[[int]$_.ProcessId] = [int]$_.ParentProcessId };',
		'$out = foreach ($p in Get-Process) { $c = $null; try { $c = $p.CPU } catch {}; [pscustomobject]@{ Id = $p.Id; PPID = $parents[[int]$p.Id]; Name = $p.ProcessName; WS = [int64]$p.WorkingSet64; Handles = [int]$p.HandleCount; CPU = $c } };',
		'$out | ConvertTo-Json -Compress',
	].join(' ')
	const rows = psJson(script)
	return Array.isArray(rows) ? rows : rows ? [rows] : []
}
/** DFS over a process snapshot; `exclude` pids are not entered (nor their descendants). */
export function processTreeFromRows(rowByPid, rootPid, exclude = new Set()) {
	const children = new Map()
	for (const r of rowByPid.values()) {
		if (!children.has(r.PPID)) children.set(r.PPID, [])
		children.get(r.PPID).push(r.Id)
	}
	const out = []; const seen = new Set([rootPid]); const stack = [rootPid]
	while (stack.length) {
		const pid = stack.pop()
		if (exclude.has(pid)) continue
		const r = rowByPid.get(pid)
		if (r) out.push(r)
		for (const c of children.get(pid) ?? []) { if (!seen.has(c)) { seen.add(c); stack.push(c) } }
	}
	return out
}
/** Roots of the real Desktop host app: "DeepSeek Harness" images whose parent is not the same image and not excluded. */
export function desktopAppRoots(rows, exclude = new Set()) {
	const image = rows.filter((r) => r.Name === DESKTOP_IMAGE_NAME)
	const ids = new Set(image.map((r) => r.Id))
	return image.filter((r) => !ids.has(r.PPID) && !exclude.has(r.Id))
}
const sumRows = (rows) => ({
	processCount: rows.length,
	workingSetBytes: rows.reduce((a, r) => a + Number(r.WS || 0), 0),
	handles: rows.reduce((a, r) => a + Number(r.Handles || 0), 0),
})
/**
 * Whole-stack sample (AO-2): ide tree + isolated Host peer tree + real Desktop host app tree
 * (the latter excludes the measurement harness / peer / IDE trees so a borrowed-Electron peer
 * is never mistaken for the Desktop app). The real product embeds the Host in the Desktop tree,
 * so `whole` (desktop + peer + ide) is an upper bound; `productEstimate` (desktop + ide) is the
 * closer real-product reading.
 */
export async function wholeStackMetrics({ idePid, hostPid }) {
	const rows = listAllProcesses()
	const byPid = new Map(rows.map((r) => [r.Id, r]))
	const excludedTree = new Set()
	for (const root of [process.pid, idePid, hostPid]) {
		if (!root) continue
		for (const r of processTreeFromRows(byPid, root)) excludedTree.add(r.Id)
	}
	const ideRows = idePid ? processTreeFromRows(byPid, idePid) : []
	const hostRows = hostPid ? processTreeFromRows(byPid, hostPid) : []
	const roots = desktopAppRoots(rows, excludedTree)
	const desktopRows = []; const seen = new Set()
	for (const root of roots) {
		for (const r of processTreeFromRows(byPid, root.Id, excludedTree)) {
			if (!seen.has(r.Id)) { seen.add(r.Id); desktopRows.push(r) }
		}
	}
	const ide = sumRows(ideRows); const hostPeer = sumRows(hostRows); const desktopApp = sumRows(desktopRows)
	const whole = {
		processCount: ide.processCount + hostPeer.processCount + desktopApp.processCount,
		workingSetBytes: ide.workingSetBytes + hostPeer.workingSetBytes + desktopApp.workingSetBytes,
		handles: ide.handles + hostPeer.handles + desktopApp.handles,
	}
	const productEstimate = {
		processCount: ide.processCount + desktopApp.processCount,
		workingSetBytes: ide.workingSetBytes + desktopApp.workingSetBytes,
		handles: ide.handles + desktopApp.handles,
	}
	return {
		sampledAt: new Date().toISOString(),
		ide, hostPeer, desktopApp, whole, productEstimate,
		desktopAppRoots: roots.map((r) => r.Id),
		desktopAppRows: desktopRows.map((r) => ({ pid: r.Id, ppid: r.PPID, name: r.Name, workingSetBytes: Number(r.WS || 0), handles: Number(r.Handles || 0) })),
		// AO-17 P2 batch 39: deduped pid set of the whole stack (ide + host peer + desktop app) so the state-aware sampler can measure idle CPU on exactly this stack.
		stackPids: [...new Set([...ideRows, ...hostRows, ...desktopRows].map((r) => Number(r.Id)))],
		totalSystemProcesses: rows.length,
	}
}
export async function freePort(start) {
	for (let p = start; p < start + 500; p++) {
		const ok = await new Promise((resolve) => {
			import('node:net').then((net) => {
				const s = net.createServer(); s.once('error', () => resolve(false)); s.listen(p, '127.0.0.1', () => s.close(() => resolve(true)))
			})
		})
		if (ok) return p
	}
	throw new Error('no free port')
}
export async function cdpTargets(port) {
	try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); return r.ok ? await r.json() : null } catch { return null }
}
export async function workbenchPages(port) {
	const targets = await cdpTargets(port)
	return (targets ?? []).filter((c) => c.type === 'page' && String(c.url).includes('workbench'))
}
/** Send one CDP command to an explicit target webSocketDebuggerUrl. */
export async function cdpSend(wsUrl, method, params = {}, timeoutMs = 10000) {
	const ws = new WebSocket(wsUrl)
	try {
		await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('ws open timeout')), 3000); ws.addEventListener('open', () => { clearTimeout(t); res() }, { once: true }); ws.addEventListener('error', () => { clearTimeout(t); rej(new Error('ws error')) }, { once: true }) })
		const result = await Promise.race([
			new Promise((res) => { ws.addEventListener('message', (ev) => { try { const m = JSON.parse(String(ev.data)); if (m.id === 1) res(m) } catch { /* ignore */ } }); ws.send(JSON.stringify({ id: 1, method, params })) }),
			new Promise((res) => setTimeout(() => res(undefined), timeoutMs)),
		])
		return result
	} finally { try { ws.close() } catch { /* ignore */ } }
}
export async function cdpEvalOn(wsUrl, expression, timeoutMs = 10000) {
	const result = await cdpSend(wsUrl, 'Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs)
	if (result === undefined || result.result?.exceptionDetails) return undefined
	return result.result?.result?.value
}
export async function cdpEval(port, expression, timeoutMs = 10000) {
	const pages = await workbenchPages(port)
	if (!pages.length) return undefined
	return cdpEvalOn(pages[0].webSocketDebuggerUrl, expression, timeoutMs)
}
export async function waitFor(fn, timeoutMs, intervalMs = 200) {
	const start = Date.now()
	while (Date.now() - start < timeoutMs) {
		const value = await fn()
		if (value) return { value, ms: Date.now() - start }
		await sleep(intervalMs)
	}
	return { value: null, ms: Date.now() - start }
}
export function killTree(pid) {
	try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { encoding: 'utf8', timeout: 15000 }) } catch { /* ignore */ }
}
export function pidAlive(pid) { try { process.kill(pid, 0); return true } catch { return false } }

/**
 * Build a fresh isolated DSH profile under runDir (no dependency on .build/wave2).
 * Forced English locale so audit selectors match; rightbar enabled for its audit.
 */
export function prepareProfile(runDir) {
	const profileDir = join(runDir, 'host-home', 'profiles', 'cdp')
	mkdirSync(join(profileDir, 'node_modules'), { recursive: true })
	const manifest = {
		name: 'dsh-profile-cdp',
		private: true,
		dependencies: {},
		dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', 'dsh-ide'] } },
	}
	writeFileSync(join(profileDir, 'package.json'), JSON.stringify(manifest, undefined, 2) + '\n')
	writeFileSync(join(profileDir, 'cordis.patch.yml'), [
		'- id: locale',
		'  name: "@deepseek-ai/dsh-client-locale"',
		'  config:',
		'    preference: en',
		'',
	].join('\n'))
	const pluginLink = join(profileDir, 'node_modules', 'dsh-ide')
	if (!existsSync(pluginLink)) symlinkSync(pluginRoot, pluginLink, 'junction')
	mkdirSync(join(runDir, 'userprofile'), { recursive: true })
	mkdirSync(join(runDir, 'localappdata'), { recursive: true })
	const surfacesDir = join(runDir, 'localappdata', 'dsh-ide', 'vscode-data', 'dsh-ide')
	mkdirSync(surfacesDir, { recursive: true })
	writeFileSync(join(surfacesDir, 'surfaces.json'), JSON.stringify({ schema: 1, surfaces: { rightbar: { installed: true, enabled: true, slot: 'editorTab' } } }, null, 2) + '\n')
	return profileDir
}
export function setRunEnv(runDir) {
	process.env.LOCALAPPDATA = join(runDir, 'localappdata')
	process.env.DSH_HOME = join(runDir, 'host-home')
	process.env.USERPROFILE = join(runDir, 'userprofile')
	process.env.HOME = join(runDir, 'userprofile')
	process.env.DSH_IDE_LOG = 'info'
}
export function startHostPeer(runDir, profileDir) {
	const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_HOME: join(runDir, 'host-home'), LOCALAPPDATA: join(runDir, 'localappdata'), USERPROFILE: join(runDir, 'userprofile'), HOME: join(runDir, 'userprofile') }
	const child = fork(HOST_ENTRY, [DSH_DIR, profileDir, INSTALL_ANCHOR, PNPM, BIN, '--frame-receiver-path', FRAME], { execPath: EXE, execArgv: ['--expose-internals'], cwd: runDir, env, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
	child.send({ type: 'desktop-auth', secret: randomBytes(32).toString('base64url') })
	return child
}
export async function waitForHostEndpoint(runDir) {
	const endpointFile = join(runDir, 'host-home', 'dsh-ide-endpoint.json')
	const ep = await waitFor(() => existsSync(endpointFile) && statSync(endpointFile).mtimeMs > Date.now() - 120000, 90000, 500)
	if (!ep.value) throw new Error('host endpoint not published within 90s')
	await sleep(1500)
	let endpoint = null
	for (let i = 0; i < 20; i++) { try { endpoint = JSON.parse(readFileSync(endpointFile, 'utf8')); if (endpoint.port && endpoint.pid) break } catch { /* retry */ } await sleep(300) }
	if (!endpoint?.port) throw new Error('host endpoint invalid')
	return endpoint
}
export const USABLE_EXPR = `JSON.stringify((() => {
	const host = document.querySelector('.dsh-surface-host');
	const stage = host ? host.getAttribute('data-dsh-shell-stage') : null;
	return { host: !!host, connected: !!(host && host.isConnected), stage,
		mainSlot: !!document.querySelector('.dsh-surface-host [data-slot="main.conversation"]'),
		composer: !!document.querySelector('[data-composer-input]'),
		slots: host ? host.querySelectorAll('[data-slot]').length : 0 };
})())`
export function parseUsable(v) {
	if (!v) return null
	try { const s = JSON.parse(v); return s.host && s.connected && s.stage === 'blocks' && s.mainSlot && s.composer ? s : null } catch { return null }
}

// ---------- AO-17 P2 batch 39: S1–S6 state-aware whole-stack sampling (plan 33 §9.1 / §12.4) ----------
/**
 * The six measurement states of plan 33 §9.1. S1–S3 are the classic window states; S4–S6 are the windowless
 * states added by AO-17: after the last window closes the IDE main + Host stay alive windowless (S4), LSH
 * spawns language servers on demand (S5), and after the background idle budget the whole tree is reclaimed
 * leaving zero residue (S6, same zero as S1). `countInIdleBudget` encodes §9.1: the idle CPU budget applies
 * to S1/S2/S4 (and S6), S3 is measured as a per-window increment, S5 is accounted separately.
 */
export const WHOLE_STACK_STATES = Object.freeze({
	S1: Object.freeze({ label: 'no IDE started (baseline)', budget: 'idle', countInIdleBudget: true }),
	S2: Object.freeze({ label: 'one window open', budget: 'window', countInIdleBudget: true }),
	S3: Object.freeze({ label: 'N windows open (N>=2; per-window increment separate)', budget: 'window', countInIdleBudget: false }),
	S4: Object.freeze({ label: 'windows closed; windowless core idle; no LSH/language server', budget: 's4', countInIdleBudget: true }),
	S5: Object.freeze({ label: 'windowless invoked: LSH + language server(s) active (accounted separately)', budget: 's5', countInIdleBudget: false }),
	S6: Object.freeze({ label: 'after windowless idle reclaim: zero residue (same as S1)', budget: 'idle', countInIdleBudget: true }),
})
/** Normalise an operator-supplied state name to S1..S6; anything else is null (never guessed). */
export function normaliseWholeStackState(value) {
	if (typeof value !== 'string') return null
	const st = value.trim().toUpperCase()
	return Object.prototype.hasOwnProperty.call(WHOLE_STACK_STATES, st) ? st : null
}
/**
 * Derive the S1–S6 state from observed signals (pure). signals: { windowCount?, ideAlive?, lshSessions?, hasRunBefore? }.
 *  - windowCount >= 2 → S3; == 1 → S2; == 0 with no IDE process → S1 (never ran) or S6 (ran, then reclaimed);
 *  - windowCount == 0 with the IDE still alive: lshSessions > 0 → S5, otherwise S4.
 * Returns null when the provided signals cannot decide (missing/contradictory input is never guessed into a state).
 */
export function classifyWholeStackState(signals) {
	const s = signals ?? {}
	const windows = typeof s.windowCount === 'number' && Number.isFinite(s.windowCount) && s.windowCount >= 0 ? s.windowCount : null
	if (windows === null) return null
	if (windows >= 2) return 'S3'
	if (windows === 1) return s.ideAlive === true ? 'S2' : null
	if (s.ideAlive === false) return s.hasRunBefore === true ? 'S6' : s.hasRunBefore === false ? 'S1' : null
	if (s.ideAlive !== true) return null
	const lsh = typeof s.lshSessions === 'number' && Number.isFinite(s.lshSessions) && s.lshSessions >= 0 ? s.lshSessions : null
	if (lsh === null) return null
	return lsh > 0 ? 'S5' : 'S4'
}
/**
 * Cross-check a sampled record against the state it was labelled with (plan 33 §7.5/§9.1). Returns
 * { ok, reasons[] }; reasons are human-readable contradictions, never silently dropped.
 * observed: { ideProcesses, lshSessions, idleCpuPercentOfOneCore? }
 */
export function wholeStackStateExpectation(state, observed) {
	const st = normaliseWholeStackState(state)
	if (st === null) return { ok: false, reasons: ['unknown whole-stack state: ' + String(state)] }
	const o = observed ?? {}
	const reasons = []
	const ide = typeof o.ideProcesses === 'number' ? o.ideProcesses : null
	const lsh = typeof o.lshSessions === 'number' ? o.lshSessions : null
	const cpu = typeof o.idleCpuPercentOfOneCore === 'number' ? o.idleCpuPercentOfOneCore : null
	if (st === 'S1' || st === 'S6') {
		if (ide === null) reasons.push('ide process count not observed')
		else if (ide !== 0) reasons.push(`${st} expects zero IDE processes, observed ${ide}`)
		if (lsh === null) reasons.push('lshSessions not observed')
		else if (lsh !== 0) reasons.push(`${st} expects zero LSH sessions, observed ${lsh}`)
	} else if (st === 'S4') {
		if (ide === null || ide < 1) reasons.push('S4 expects the windowless core process tree (ideProcesses >= 1)')
		if (lsh === null) reasons.push('lshSessions not observed')
		else if (lsh !== 0) reasons.push(`S4 expects LSH/language servers to be gone, observed ${lsh} session(s) — that is S5`)
	} else if (st === 'S5') {
		if (lsh === null) reasons.push('lshSessions not observed')
		else if (lsh < 1) reasons.push('S5 expects at least one active LSH/language server session, observed ' + lsh)
	} else {
		if (ide === null || ide < 1) reasons.push(`${st} expects a running IDE process tree`)
	}
	// §9.1: the idle CPU budget (<= 0.8% of one core) applies to S1/S2/S4 (and S6); S5/S3 are accounted separately.
	if (WHOLE_STACK_STATES[st].countInIdleBudget && cpu !== null && cpu > 0.8) reasons.push(`idle CPU ${cpu}% of one core exceeds the 0.8% idle budget`)
	return { ok: reasons.length === 0, reasons }
}
/**
 * State-aware whole-stack sample (plan 33 §9.1/§12.4). Wraps wholeStackMetrics with the S1–S6 label, the
 * whole-stack idle CPU window (idleCpuPids over the same deduped pid set), the optional LSH pool stats, and
 * an expectation cross-check so a mislabelled capture cannot be recorded as evidence.
 * `lshStats` is the dshLshClient stats() snapshot ({ sessions, tsSessions, ... }); omit it when no LSH host exists.
 */
export async function wholeStackStateSample({ state, idePid, hostPid, idleSeconds = 0, lshStats = null } = {}) {
	const st = normaliseWholeStackState(state)
	if (st === null) throw new TypeError('wholeStackStateSample: state must be one of S1..S6, got ' + String(state))
	const base = await wholeStackMetrics({ idePid, hostPid })
	const lshSessions = lshStats && typeof lshStats.sessions === 'number' ? lshStats.sessions + (typeof lshStats.tsSessions === 'number' ? lshStats.tsSessions : 0) : null
	let idleCpuWhole = null
	if (idleSeconds > 0 && base.stackPids.length > 0) idleCpuWhole = await idleCpuPids(base.stackPids, idleSeconds)
	const observed = { ideProcesses: base.ide.processCount, lshSessions, idleCpuPercentOfOneCore: idleCpuWhole?.percentOfOneCore ?? null }
	return {
		state: st,
		stateLabel: WHOLE_STACK_STATES[st].label,
		budgetClass: WHOLE_STACK_STATES[st].budget,
		countInIdleBudget: WHOLE_STACK_STATES[st].countInIdleBudget,
		...base,
		lshStats: lshStats ?? null,
		lshSessions,
		idleCpuWhole,
		observed,
		expectation: wholeStackStateExpectation(st, observed),
	}
}

// CLI: node scripts/dsh-opt-env.mjs --whole-stack-state S4 [--ide-pid N] [--host-pid N] [--idle-seconds N] [--lsh-stats JSON] [--out FILE]
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const argv = process.argv.slice(2)
	const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined }
	const usage = 'usage: node scripts/dsh-opt-env.mjs --whole-stack-state S1..S6 [--ide-pid N] [--host-pid N] [--idle-seconds N] [--lsh-stats JSON] [--out FILE]'
	if (argv.includes('--help') || !argv.includes('--whole-stack-state')) {
		console.log(usage)
		process.exit(argv.includes('--help') ? 0 : 2)
	}
	const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : undefined }
	let lshStats = null
	const rawStats = arg('--lsh-stats')
	if (rawStats !== undefined) { try { lshStats = JSON.parse(rawStats) } catch { console.error('invalid --lsh-stats JSON'); process.exit(2) } }
	const sample = await wholeStackStateSample({ state: arg('--whole-stack-state'), idePid: num(arg('--ide-pid')), hostPid: num(arg('--host-pid')), idleSeconds: num(arg('--idle-seconds')) ?? 0, lshStats })
	const text = JSON.stringify(sample, null, 2)
	const outFile = arg('--out')
	if (outFile) { writeFileSync(outFile, text + '\n', 'utf8'); console.log(`wrote ${outFile} state=${sample.state} expectation=${sample.expectation.ok ? 'ok' : 'MISMATCH: ' + sample.expectation.reasons.join('; ')}`) }
	else console.log(text)
}

export { existsSync, mkdirSync, readFileSync, statSync, writeFileSync }
