#!/usr/bin/env node
/**
 * Wave 0 (WB-Q8 / WB-Q25) performance / size / resource baseline.
 *
 * Low-risk measurement entry. Does NOT change product behavior. It launches the
 * staged IDE app in an isolated real Host env (temp LOCALAPPDATA + DSH_HOME,
 * same pattern as real-host-acceptance.mjs) via the borrowed Desktop Electron,
 * with CDP enabled, and measures:
 *   - cold start → window ready (workbench CDP page with document.readyState complete)
 *   - cold start → DSH surface usable ([data-dsh-shell-stage="blocks"|"shell"] + main canvas)
 *   - steady-state process count / working set / handle count
 *   - idle CPU% over an idle window (tree CPU delta / elapsed; 100% = one core)
 *   - package sizes: staged app, node_modules.asar, in-tree dsh/client lib bytes,
 *     dsh/client total, extensions, plugin tgz (if present)
 *
 * Usage (Windows; run under Desktop Electron-as-Node so asar Host peers resolve):
 *   $env:ELECTRON_RUN_AS_NODE='1'
 *   & "C:\...\DeepSeek Harness.exe" scripts/dsh-perf-baseline.mjs --runs 3 [--record <path>]
 *
 * Only an explicit `--record <path>` writes a baseline file. Otherwise the
 * numbers are printed only.
 */
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, statSync, lstatSync } from 'node:fs'
import { tmpdir, cpus, totalmem } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { installPrepare } from '../packages/host/src/adapters/runtime/install-prepare.ts'
import { launch } from '../packages/host/src/adapters/runtime/launch.ts'
import { observeProcessTree, waitForPidExit } from '../packages/host/src/adapters/runtime/process-control.ts'
import { closeWindowsForPid, terminateJob } from '../packages/host/src/adapters/native/control.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const pluginRoot = join(repoRoot, 'packages', 'host')
const appDir = join(pluginRoot, 'app')

const argv = process.argv.slice(2)
const argValue = (name, fallback) => {
	const i = argv.indexOf(name)
	return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback
}
const runs = Number(argValue('--runs', '3'))
const recordPath = argValue('--record', null)
const logPath = argValue('--log', null)
function logFile(line) {
	if (!logPath) return
	try {
		const fs = process.getBuiltinModule('node:fs')
		fs.mkdirSync(dirname(resolve(repoRoot, logPath)), { recursive: true })
		fs.appendFileSync(resolve(repoRoot, logPath), `${new Date().toISOString()} ${line}\n`, 'utf8')
	} catch { /* ignore */ }
}
const idleSeconds = Number(argValue('--idle-seconds', '5'))
const settleSeconds = Number(argValue('--settle-seconds', '8'))
const folder = argValue('--folder', repoRoot)

function median(values) {
	const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b)
	if (nums.length === 0) return null
	const mid = Math.floor(nums.length / 2)
	return nums.length % 2 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2)
}

function dirBytes(dir) {
	if (!existsSync(dir)) return 0
	let total = 0
	const stack = [dir]
	while (stack.length) {
		const cur = stack.pop()
		for (const ent of readdirSync(cur, { withFileTypes: true })) {
			const p = join(cur, ent.name)
			if (ent.isDirectory()) stack.push(p)
			else if (ent.isFile()) total += statSync(p).size
		}
	}
	return total
}

function packageMetrics() {
	const manifest = JSON.parse(readFileSync(join(repoRoot, 'dsh', 'client', 'lib-manifest.json'), 'utf8'))
	let inTreeLibBytes = 0
	for (const name of manifest.packages) inTreeLibBytes += dirBytes(join(repoRoot, 'dsh', 'client', name, 'lib'))
	const tgzDir = join(pluginRoot, 'dist')
	const tgz = existsSync(tgzDir) ? readdirSync(tgzDir).find((n) => /^dsh-ide-.*\.tgz$/.test(n)) : undefined
	return {
		stagedAppBytes: dirBytes(appDir),
		// lstat: under Electron-as-Node the .asar is a virtual directory, so
		// statSync reports a directory (size 0) and dirBytes recurses inside it.
		asarBytes: existsSync(join(appDir, 'node_modules.asar')) ? lstatSync(join(appDir, 'node_modules.asar')).size : null,
		inTreePackages: manifest.packages.length,
		inTreeLibBytes,
		dshClientBytes: dirBytes(join(repoRoot, 'dsh', 'client')),
		extensionsBytes: dirBytes(join(appDir, 'extensions')),
		pluginTgz: tgz ? { path: join(tgzDir, tgz), bytes: statSync(join(tgzDir, tgz)).size } : null,
	}
}

function psProcessTable(pids) {
	if (pids.length === 0) return new Map()
	const filter = pids.map((p) => `$_.Id -eq ${p}`).join(' -or ')
	const script = `Get-Process | Where-Object { ${filter} } | Select-Object Id,HandleCount,WorkingSet64,CPU | ConvertTo-Json -Compress`
	const r = spawnSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' })
	if (r.status !== 0) return new Map()
	try {
		const raw = JSON.parse((r.stdout || 'null').trim() || 'null')
		const rows = Array.isArray(raw) ? raw : raw ? [raw] : []
		return new Map(rows.map((row) => [Number(row.Id), row]))
	} catch {
		return new Map()
	}
}

async function cdpTargets(port) {
	try {
		const r = await fetch(`http://127.0.0.1:${port}/json/list`)
		return r.ok ? await r.json() : null
	} catch {
		return null
	}
}

async function cdpEval(port, expression, timeoutMs = 15000) {
	const targets = await cdpTargets(port)
	if (!targets) return undefined
	const target = targets.find((c) => c.type === 'page' && String(c.url).includes('workbench'))
	if (!target) return undefined
	const ws = new WebSocket(target.webSocketDebuggerUrl)
	try {
		await Promise.race([
			new Promise((resolveOpen, rejectOpen) => {
				ws.addEventListener('open', () => resolveOpen(), { once: true })
				ws.addEventListener('error', () => rejectOpen(new Error('cdp socket error')), { once: true })
			}),
			new Promise((r) => setTimeout(r, 2000)),
		])
		const result = await Promise.race([
			new Promise((resolveResult, rejectResult) => {
				ws.addEventListener('message', (event) => {
					try {
						const msg = JSON.parse(String(event.data))
						if (msg.id === 1) resolveResult(msg)
					} catch { /* ignore */ }
				})
				ws.addEventListener('error', () => rejectResult(new Error('cdp socket error')), { once: true })
				ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
			}),
			new Promise((resolveTimeout) => setTimeout(() => resolveTimeout(undefined), timeoutMs)),
		])
		if (result === undefined) return undefined
		if (result.result?.exceptionDetails) return undefined
		return result.result?.result?.value
	} finally {
		try { ws.close() } catch { /* ignore */ }
	}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitFor(fn, timeoutMs, intervalMs = 150) {
	const start = Date.now()
	while (Date.now() - start < timeoutMs) {
		const value = await fn()
		if (value) return { value, ms: Date.now() - start }
		await sleep(intervalMs)
	}
	return { value: null, ms: Date.now() - start }
}

async function measureRun(sample, pid, port, t0, errors, run) {
	// Window ready: workbench CDP page present + document.readyState complete.
	const ready = await waitFor(async () => {
		const v = await cdpEval(port, 'document.readyState')
		return v === 'complete'
	}, 90_000, 250)
	sample.windowReadyMs = ready.value ? Date.now() - t0 : null
	if (!ready.value) errors.push(`run ${run}: window not ready within timeout`)

	// DSH surface usable: shell stage blocks|shell and main canvas mounted.
	// Note: a standalone launch of the IDE app (without the DSH Host plugin
	// providing the `dsh-ide:boot` payload) never mounts the DSH shell host —
	// `.dsh-surface-host` / `[data-dsh-shell-stage]` are absent and only the
	// workbench canvases exist. Record that honestly as "not measured" rather
	// than fabricating a usable time.
	const surfaceHost = await waitFor(async () => {
		const v = await cdpEval(port, `JSON.stringify({
			host: !!document.querySelector('.dsh-surface-host'),
			parking: !!document.querySelector('.dsh-surface-parking'),
			stage: (() => { const s = document.querySelector('[data-dsh-shell-stage]'); return s ? s.getAttribute('data-dsh-shell-stage') : null })(),
			canvas: !!document.querySelector('[data-dsh-canvas="main"]')
		})`)
		if (!v) return null
		try { return JSON.parse(v) } catch { return null }
	}, 15_000, 500)
	sample.surfaceHostPresent = surfaceHost.value ? surfaceHost.value.host : null
	sample.surfaceParkingPresent = surfaceHost.value ? surfaceHost.value.parking : null
	sample.dshStage = surfaceHost.value ? surfaceHost.value.stage : null
	const usable = surfaceHost.value && surfaceHost.value.host && surfaceHost.value.canvas
		&& (surfaceHost.value.stage === 'blocks' || surfaceHost.value.stage === 'shell')
	if (usable) {
		const usable2 = await waitFor(async () => {
			const v = await cdpEval(port, `(() => {
				const shell = document.querySelector('.dsh-surface-host');
				const canvas = document.querySelector('[data-dsh-canvas="main"]');
				return shell && canvas && ['blocks','shell'].includes(shell.getAttribute('data-dsh-shell-stage') || '') ? 'yes' : null;
			})()`)
			return v === 'yes'
		}, 15_000, 500)
		sample.dshUsableMs = usable2.value ? Date.now() - t0 : null
	} else {
		sample.dshUsableMs = null
		sample.dshUsableNotMeasuredReason = surfaceHost.value && !surfaceHost.value.host
			? 'standalone launch (no DSH Host plugin boot payload): .dsh-surface-host / [data-dsh-shell-stage] absent; only workbench canvases mounted'
			: `DSH shell host present but stage=${String(sample.dshStage)} canvas=${String(surfaceHost.value?.canvas)}`
		if (!surfaceHost.value || !surfaceHost.value.host) {
			// Expected in a standalone launch; not a measurement failure.
			logFile(`run ${run}: DSH shell not mounted (standalone, no Host boot payload) — dshUsableMs recorded as null`)
		} else {
			errors.push(`run ${run}: DSH shell host present but not usable (stage=${String(sample.dshStage)})`)
		}
	}

	// Steady state after settle.
	await sleep(settleSeconds * 1000)
	const tree = await observeProcessTree(pid)
	sample.steadyProcessCount = tree.length
	const table = psProcessTable(tree.map((r) => r.pid))
	let workingSet = 0
	let handles = 0
	let missing = 0
	for (const row of tree) {
		const ps = table.get(row.pid)
		if (!ps) { missing += 1; continue }
		workingSet += Number(ps.WorkingSet64 ?? 0)
		handles += Number(ps.HandleCount ?? 0)
	}
	sample.steadyWorkingSetBytes = workingSet
	sample.steadyHandleCount = handles
	sample.steadyProcessesMissingMetrics = missing
	sample.steadyTree = tree.map((r) => ({ pid: r.pid, name: r.name, memory: r.memory ?? null }))

	// Idle CPU: sample CPU seconds before/after an idle window.
	const tableA = psProcessTable(tree.map((r) => r.pid))
	const tA = Date.now()
	await sleep(idleSeconds * 1000)
	const tableB = psProcessTable(tree.map((r) => r.pid))
	const elapsed = (Date.now() - tA) / 1000
	let cpuDelta = 0
	for (const [p, rowB] of tableB) {
		const rowA = tableA.get(p)
		if (rowA && typeof rowB.CPU === 'number' && typeof rowA.CPU === 'number') cpuDelta += rowB.CPU - rowA.CPU
	}
	sample.idleCpuPercentOfOneCore = elapsed > 0 ? Math.round((cpuDelta / elapsed) * 10000) / 100 : null
	sample.idleCpuWindowSeconds = elapsed
	const tableC = psProcessTable(tree.map((r) => r.pid))
	let idleWorkingSet = 0
	for (const row of tree) {
		const ps = tableC.get(row.pid)
		if (ps) idleWorkingSet += Number(ps.WorkingSet64 ?? 0)
	}
	sample.idleWorkingSetBytes = idleWorkingSet
}

async function freePort() {
	const net = await import('node:net')
	return await new Promise((resolvePort, rejectPort) => {
		const srv = net.createServer()
		srv.once('error', rejectPort)
		srv.listen(0, '127.0.0.1', () => {
			const { port } = srv.address()
			srv.close(() => resolvePort(port))
		})
	})
}

async function killTree(pid) {
	try { terminateJob(pid) } catch { /* ignore */ }
	try {
		spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { encoding: 'utf8', timeout: 10000 })
	} catch { /* ignore */ }
}

async function main() {
	const metrics = packageMetrics()
	const samples = []
	const errors = []

	for (let run = 0; run < runs; run += 1) {
		const iso = mkdtempSync(join(tmpdir(), 'dsh-perf-iso-'))
		process.env.LOCALAPPDATA = iso
		process.env.DSH_HOME = join(iso, 'dsh-home')
		process.env.DSH_DESKTOP_DSH_DIR ||= 'C:\\Users\\xiaow\\AppData\\Local\\Programs\\DeepSeek Harness'
		delete process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR
		const port = await freePort()
		process.env.DSH_IDE_CDP = String(port)





		const installed = await installPrepare({ pluginRoot, appDir })
		if (!installed.ok) {
			logFile(`run ${run}: install failed: ${installed.error}`)
			errors.push(`run ${run}: install failed: ${installed.error}`)
			continue
		}
		logFile(`run ${run}: install ok appDir=${installed.stamp?.appDir} runtime=${installed.stamp?.runtimeDir}`)
		const sample = { run, port, iso }
		const t0 = Date.now()
		let started
		try {
			started = await launch({ stamp: installed.stamp, extraArgs: [folder], existingIdePid: null, kind: 'cold', trackIde: () => {} })
		} catch (error) {
			logFile(`run ${run}: launch failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
			errors.push(`run ${run}: launch failed: ${error instanceof Error ? error.message : String(error)}`)
			continue
		}
		const pid = started.pid
		sample.pid = pid
		logFile(`run ${run}: launched pid=${pid} port=${port}`)
		try {
			await measureRun(sample, pid, port, t0, errors, run)
		} catch (error) {
			logFile(`run ${run}: measure threw: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
			errors.push(`run ${run}: ${error instanceof Error ? error.message : String(error)}`)
		} finally {
			try { closeWindowsForPid(pid) } catch { /* ignore */ }
			const abort = new AbortController()
			const timer = setTimeout(() => abort.abort(), 15000)
			let exited = false
			try { exited = await waitForPidExit(pid, abort.signal) } catch { /* ignore */ }
			clearTimeout(timer)
			let residual = []
			try { residual = await observeProcessTree(pid) } catch { /* ignore */ }
			if (residual.length > 0) {
				logFile(`run ${run}: ${residual.length} residual after graceful close — force killing`)
				await killTree(pid)
				await sleep(1500)
				try { residual = await observeProcessTree(pid) } catch { /* ignore */ }
			}
			sample.closed = exited
			sample.residualAfterClose = residual.length
			logFile(`run ${run}: closed exited=${exited} residual=${residual.length}`)
		}
		samples.push(sample)
		logFile(`run ${run}: ready=${sample.windowReadyMs}ms usable=${sample.dshUsableMs}ms stage=${sample.dshStage} procs=${sample.steadyProcessCount} mem=${sample.steadyWorkingSetBytes} handles=${sample.steadyHandleCount} idleCpu=${sample.idleCpuPercentOfOneCore}%`)
		console.log(`run ${run}: ready=${sample.windowReadyMs}ms usable=${sample.dshUsableMs}ms stage=${sample.dshStage} procs=${sample.steadyProcessCount} mem=${sample.steadyWorkingSetBytes} handles=${sample.steadyHandleCount} idleCpu=${sample.idleCpuPercentOfOneCore}%`)
	}

	const medians = {
		windowReadyMs: median(samples.map((s) => s.windowReadyMs)),
		dshUsableMs: median(samples.map((s) => s.dshUsableMs)),
		steadyProcessCount: median(samples.map((s) => s.steadyProcessCount)),
		steadyWorkingSetBytes: median(samples.map((s) => s.steadyWorkingSetBytes)),
		steadyHandleCount: median(samples.map((s) => s.steadyHandleCount)),
		idleCpuPercentOfOneCore: median(samples.map((s) => s.idleCpuPercentOfOneCore)),
		idleWorkingSetBytes: median(samples.map((s) => s.idleWorkingSetBytes)),
	}
	const report = {
		schema: 1,
		kind: 'dsh-ide-workbench-wave0-baseline',
		recordedAt: new Date().toISOString(),
		method: 'scripts/dsh-perf-baseline.mjs',
		runs,
		idleSeconds,
		settleSeconds,
		folder,
		head: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).stdout.trim(),
		machine: {
			os: `${process.getBuiltinModule('node:os').type()} ${process.getBuiltinModule('node:os').release()}`,
			arch: process.arch,
			cpuModel: cpus()[0]?.model,
			cpuCount: cpus().length,
			totalMemMB: Math.round(totalmem() / 1048576),
			node: process.version,
			electron: process.versions.electron ?? null,
		},
		notes: [
			'windowReadyMs = launch() start → CDP workbench page document.readyState === complete.',
			'dshUsableMs = launch() start → shell stage blocks|shell and [data-dsh-canvas=main] present.',
			'steadyWorkingSetBytes/handle count = sum over process tree (windows-process-tree) joined to PowerShell Get-Process by pid after settle.',
			'idleCpuPercentOfOneCore = tree CPU delta seconds / idle window seconds * 100 (100 = one core).',
			'All runs use isolated temp LOCALAPPDATA + DSH_HOME; no user profile touched.',
		],
		packages: metrics,
		samples,
		medians,
		errors,
		ok: errors.length === 0,
	}
	if (recordPath) {
		mkdirSync(dirname(resolve(repoRoot, recordPath)), { recursive: true })
		writeFileSync(resolve(repoRoot, recordPath), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
		logFile(`recorded ${recordPath}`)
		console.log(`recorded ${recordPath}`)
	}
	logFile(`done ok=${report.ok} medians=${JSON.stringify(medians)} errors=${JSON.stringify(errors)}`)
	console.log(JSON.stringify({ medians, packages: metrics, errors, ok: report.ok }, null, 2))
	if (!report.ok) process.exitCode = 1
}

process.on('uncaughtException', (error) => {
	logFile(`UNCAUGHT: ${error?.stack ?? String(error)}`)
	console.error(error)
	process.exit(1)
})
process.on('unhandledRejection', (error) => {
	logFile(`UNHANDLED: ${error?.stack ?? String(error)}`)
	console.error(error)
	process.exit(1)
})
	// Electron-as-Node does not keep the event loop alive for pending undici
	// fetch sockets (no ref'd handle), so the process exits before measuring.
	// Keep an explicit ref'd interval alive for the whole measurement.
	const keepAlive = setInterval(() => {}, 1000)
	try {
		await main()
	} finally {
		clearInterval(keepAlive)
	}
