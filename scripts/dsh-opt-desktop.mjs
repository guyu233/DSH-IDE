#!/usr/bin/env node
// AO stage-1: isolated real DSH Desktop host baseline (idle, no IDE).
// Read-only measurement: launches the installed Desktop app with a private userData/DSH_HOME/APPDATA/LOCALAPPDATA/USERPROFILE,
// waits for the real workspace UI (dsh-app://app/), then samples the owned process tree via scripts/dsh-opt-env.mjs.
// Usage (plain node, from repo root): node scripts/dsh-opt-desktop.mjs --runs 3 --settle-seconds 10 --idle-seconds 5 --out .build/opt/ao-stage1/desktop-baseline.json
import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync, createWriteStream } from 'node:fs'
import { join, resolve } from 'node:path'
import { repoRoot, EXE, sleep, median, machineFingerprint, listAllProcesses, processTreeFromRows, freePort } from './dsh-opt-env.mjs'

const argv = process.argv.slice(2)
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback }
const runs = Number(arg('--runs', '3'))
const settleSeconds = Number(arg('--settle-seconds', '10'))
const idleSeconds = Number(arg('--idle-seconds', '5'))
const outPath = resolve(repoRoot, arg('--out', '.build/opt/ao-stage1/desktop-baseline.json'))
const outDir = join(outPath, '..')
const runRoot = join(outPath, '..', 'desktop-baseline')
mkdirSync(runRoot, { recursive: true })
const logPath = outPath.replace(/\.json$/, '.log')
const log = (m) => { const s = new Date().toISOString() + ' ' + m; console.log(s); try { appendFileSync(logPath, s + '\n') } catch { /* log only */ } }

function envFor(run) {
	const env = {}
	for (const [k, v] of Object.entries(process.env)) { if (k === 'ELECTRON_RUN_AS_NODE' || k.startsWith('DSH_')) continue; env[k] = v }
	env.DSH_HOME = join(run, 'host-home')
	env.APPDATA = join(run, 'appdata'); env.LOCALAPPDATA = join(run, 'localappdata'); env.USERPROFILE = join(run, 'userprofile'); env.HOME = join(run, 'userprofile')
	env.TEMP = join(run, 'temp'); env.TMP = join(run, 'temp')
	env.DSH_DESKTOP_OPEN_DEVTOOLS = '0'
	return env
}
async function targets(port) { try { const r = await fetch('http://127.0.0.1:' + port + '/json/list'); return await r.json() } catch { return null } }
async function evalOn(wsUrl, expression, timeoutMs = 8000) {
	const ws = new WebSocket(wsUrl)
	try {
		await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('ws open timeout')), 3000); ws.addEventListener('open', () => { clearTimeout(t); res() }, { once: true }); ws.addEventListener('error', () => { clearTimeout(t); rej(new Error('ws error')) }, { once: true }) })
		const r = await Promise.race([
			new Promise((res) => { ws.addEventListener('message', (ev) => { try { const m = JSON.parse(String(ev.data)); if (m.id === 1) res(m) } catch { /* ignore */ } }); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })) }),
			new Promise((res) => setTimeout(() => res(undefined), timeoutMs)),
		])
		return r?.result?.result?.value
	} finally { try { ws.close() } catch { /* ignore */ } }
}
function tree(rows, rootPid) {
	const byPid = new Map(rows.map((r) => [r.Id, r]))
	const t = processTreeFromRows(byPid, rootPid)
	let ws = 0, handles = 0
	for (const r of t) { ws += Number(r.WS || 0); handles += Number(r.Handles || 0) }
	return { rows: t, count: t.length, workingSetBytes: ws, handles }
}
const pidAlive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }

const report = { schema: 1, kind: 'dsh-opt-desktop-idle', recordedAt: new Date().toISOString(), method: 'scripts/dsh-opt-desktop.mjs', runs, settleSeconds, idleSeconds, machine: machineFingerprint(), exe: EXE, notes: [
	'Isolated real Desktop app: private --user-data-dir + DSH_HOME/APPDATA/LOCALAPPDATA/USERPROFILE/TEMP; no user plugins (fresh desktop profile: dsh-base/dsh-web-app/dsh-desktop-host only); no IDE opened; ELECTRON_RUN_AS_NODE removed.',
	'Tree = descendants of the spawned Desktop main pid; working set / handles from Get-Process; idle CPU = sum(CPU delta seconds)/wall seconds*100 (100 = one core).',
	'Does not touch or kill the user\'s running Desktop; only the spawned pid tree is terminated at run end.',
], samples: [], errors: [] }

for (let i = 1; i <= runs; i++) {
	const run = join(runRoot, 'run-' + i)
	for (const d of ['userdata', 'host-home', 'appdata', 'localappdata', 'userprofile', 'temp']) mkdirSync(join(run, d), { recursive: true })
	const port = await freePort(9400 + i * 20)
	const stdout = createWriteStream(join(run, 'desktop.stdout.log')); const stderr = createWriteStream(join(run, 'desktop.stderr.log'))
	log('run ' + i + ': spawning isolated Desktop on CDP ' + port)
	const child = spawn(EXE, ['--remote-debugging-port=' + String(port), '--user-data-dir=' + join(run, 'userdata')], { cwd: run, env: envFor(run), detached: true, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false })
	child.stdout.pipe(stdout); child.stderr.pipe(stderr); child.unref()
	const sample = { run: i, rootPid: child.pid, cdpPort: port, startedAt: new Date().toISOString(), startup: {} }
	try {
		const t0 = Date.now()
		let target = null
		for (let n = 0; n < 180 && !target; n++) { await sleep(500); const l = await targets(port); if (Array.isArray(l)) target = l.find((t) => t.type === 'page' && String(t.url).startsWith('dsh-app://')) ?? null }
		if (!target) throw new Error('dsh-app page did not appear within 90s')
		sample.startup.pageAppearedMs = Date.now() - t0
		let last = null
		for (let n = 0; n < 240; n++) {
			const v = await evalOn(target.webSocketDebuggerUrl, "JSON.stringify((() => ({ ready: document.readyState, composer: !!document.querySelector('[data-composer-input]'), text: document.body ? document.body.innerText.slice(0, 400) : '', dshDesktop: typeof window.dshDesktop, onboarding: typeof window.dshOnboarding }))())")
			if (v) { try { last = JSON.parse(v) } catch { /* ignore */ } }
			if (last && last.ready === 'complete' && /新会话|New session|New chat|描述你想要构建/.test(last.text)) break
			await sleep(500)
		}
		sample.startup.workspaceVisibleMs = Date.now() - t0
		sample.ui = last
		if (!last || last.ready !== 'complete') throw new Error('workspace UI not ready within 120s')
		log('run ' + i + ': app=' + sample.startup.pageAppearedMs + 'ms workspace=' + sample.startup.workspaceVisibleMs + 'ms root=' + child.pid)
		await sleep(settleSeconds * 1000)
		sample.samples = []
		for (let k = 0; k < 3; k++) {
			const a = tree(listAllProcesses(), child.pid); const ta = Date.now()
			await sleep(idleSeconds * 1000)
			const rowsB = listAllProcesses(); const b = tree(rowsB, child.pid); const elapsed = (Date.now() - ta) / 1000
			const aMap = new Map(a.rows.map((r) => [r.Id, r]))
			let deltaCpu = 0; let missing = 0
			for (const r of b.rows) { const ra = aMap.get(r.Id); if (!ra || typeof r.CPU !== 'number' || typeof ra.CPU !== 'number') { missing += 1; continue } deltaCpu += r.CPU - ra.CPU }
			const point = { at: new Date().toISOString(), processCount: b.count, workingSetBytes: b.workingSetBytes, handles: b.handles, idleCpuPercentOfOneCore: elapsed > 0 ? Math.round(deltaCpu / elapsed * 10000) / 100 : null, cpuWindowSeconds: Math.round(elapsed * 10) / 10, cpuMissingPids: missing, rows: b.rows.map((r) => ({ pid: r.Id, ppid: r.PPID, name: r.Name, workingSetBytes: Number(r.WS || 0), handles: Number(r.Handles || 0), cpuSeconds: r.CPU ?? null })).sort((x, y) => y.workingSetBytes - x.workingSetBytes) }
			sample.samples.push(point)
			log('run ' + i + ' sample ' + (k + 1) + ': procs=' + b.count + ' ws=' + b.workingSetBytes + ' handles=' + b.handles + ' cpu=' + point.idleCpuPercentOfOneCore + '%')
			await sleep(1500)
		}
		sample.medians = { processCount: median(sample.samples.map((s) => s.processCount)), workingSetBytes: median(sample.samples.map((s) => s.workingSetBytes)), handles: median(sample.samples.map((s) => s.handles)), idleCpuPercentOfOneCore: median(sample.samples.map((s) => s.idleCpuPercentOfOneCore)) }
	} catch (error) {
		sample.error = error instanceof Error ? error.stack ?? error.message : String(error); report.errors.push('run ' + i + ': ' + (error?.message ?? error)); log('run ' + i + ' ERROR ' + sample.error)
	} finally {
		try { process.kill(child.pid) } catch { /* ignore */ }
		try { const { spawnSync } = await import('node:child_process'); spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { encoding: 'utf8', timeout: 20000, windowsHide: true }) } catch { /* ignore */ }
		for (let n = 0; n < 30 && pidAlive(child.pid); n++) await sleep(300)
		sample.closed = !pidAlive(child.pid)
		try { child.stdout?.destroy(); child.stderr?.destroy(); stdout.end(); stderr.end() } catch { /* ignore */ }
	}
	report.samples.push(sample)
	writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
}
const ok = report.samples.filter((s) => !s.error && s.medians)
report.medians = ok.length ? { processCount: median(ok.map((s) => s.medians.processCount)), workingSetBytes: median(ok.map((s) => s.medians.workingSetBytes)), handles: median(ok.map((s) => s.medians.handles)), idleCpuPercentOfOneCore: median(ok.map((s) => s.medians.idleCpuPercentOfOneCore)), workspaceVisibleMs: median(ok.map((s) => s.startup.workspaceVisibleMs)) } : null
report.ok = report.errors.length === 0 && ok.length === runs
writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
log('DONE ok=' + report.ok + ' medians=' + JSON.stringify(report.medians) + ' errors=' + JSON.stringify(report.errors))
process.exit(report.ok ? 0 : 1)
