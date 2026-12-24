#!/usr/bin/env node
/**
 * Overall-optimization connected-state measurement (stage 1 baseline; stages 3/4 re-run it).
 *
 * Runs the real isolated Host peer (desktop-host forked with desktop-auth IPC) and a real IDE
 * launched against it (launch() with the staged app), then measures over CDP + OS process tables:
 *   windowReadyMs   launch() start -> workbench page document.readyState === complete
 *   dshUsableMs     launch() start -> DSH surface usable (.dsh-surface-host + stage blocks +
 *                   [data-slot="main.conversation"] + [data-composer-input])
 *   steady process count / working set / handles / idle CPU (IDE tree, plus Host tree)
 *   drift           long-idle working-set / handle / process delta + idle CPU over the window
 *   multi-window    second window via --new-window: pages, usable, process/memory delta, close
 *   context         live editor snapshot + boot payload char sizes (for the token group)
 *
 * Usage (run under Electron-as-Node, from repo root):
 *   $env:ELECTRON_RUN_AS_NODE='1'
 *   & "<Desktop>\DeepSeek Harness.exe" scripts/dsh-opt-connected.mjs --runs 3 --idle-seconds 5 --settle-seconds 8 --drift-seconds 120 --drift-runs 1 --multi-window --out .build/opt/connected/report.json
 */
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import {
	repoRoot, appDir, pluginRoot, sleep, median, machineFingerprint, treeMetrics, idleCpu, freePort,
	cdpEval, workbenchPages, cdpEvalOn, waitFor, killTree, pidAlive, prepareProfile, setRunEnv,
	startHostPeer, waitForHostEndpoint, USABLE_EXPR, parseUsable, idleCpuPids, wholeStackMetrics,
} from './dsh-opt-env.mjs'

const argv = process.argv.slice(2)
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback }
const has = (name) => argv.includes(name)
const runs = Number(arg('--runs', '3'))
const idleSeconds = Number(arg('--idle-seconds', '5'))
const settleSeconds = Number(arg('--settle-seconds', '8'))
const driftSeconds = Number(arg('--drift-seconds', '0'))
const driftRuns = Number(arg('--drift-runs', '1'))
const multiWindow = has('--multi-window')
const outPath = resolve(repoRoot, arg('--out', '.build/opt/connected/report.json'))
const outDir = dirname(outPath)
// Per-invocation run root. NEVER reuse a fixed run-1/run-2/run-3 directory: old
// run dirs keep the previous code.lock (a stale primary pid) and Electron's
// recursive removal follows the profile's dsh-ide junction into packages/host.
// Same convention as probe-launch-window-visible.mjs (fresh dir per call).
const runRoot = join(outDir, 'runs', `run-${new Date().toISOString().replace(/[:.]/g, '-')}`)
const rawDir = runRoot
const logPath = join(outDir, 'connected.log')
mkdirSync(rawDir, { recursive: true })
const log = (line) => { const s = `${new Date().toISOString()} ${line}`; appendFileSync(logPath, s + '\n'); console.log(s) }

async function main() {
	const appBundle = join(appDir, 'out', 'vs', 'workbench', 'workbench.desktop.main.js')
	const report = {
		schema: 1, kind: 'dsh-opt-connected',
		appBundleSha256: createHash('sha256').update(readFileSync(appBundle)).digest('hex'),
		appBundleBytes: statSync(appBundle).size,
		recordedAt: new Date().toISOString(),
		method: 'scripts/dsh-opt-connected.mjs',
		runs, idleSeconds, settleSeconds, driftSeconds, driftRuns, multiWindow,
		electron: process.versions.electron ?? null,
		machine: machineFingerprint(),
		definitions: {
			windowReadyMs: 'launch() start -> workbench CDP page document.readyState === complete',
			dshUsableMs: 'launch() start -> .dsh-surface-host connected + data-dsh-shell-stage === blocks + [data-slot="main.conversation"] + [data-composer-input]',
			processCount: 'process tree (windows-process-tree) of the IDE main pid; host tree reported separately',
			idleCpuPercentOfOneCore: 'tree CPU delta seconds / idle window seconds * 100 (100 = one core)',
			drift: 'idle working set / handle / process delta between settle+idle end and driftSeconds later',
			multiWindow: 'second window opened with --new-window on the same primary instance; pages + usable + tree delta',
			wholeStack: 'AO-2 whole-stack sample: ide tree + isolated Host peer tree + real Desktop host app tree (all "DeepSeek Harness" processes not descended from this harness/peer/ide), PID-deduped working-set / handles / count sum; desktopApp is sampled live from the running Desktop app; productEstimate = ide + desktopApp (real product embeds Host in Desktop tree; whole adds the isolated peer so it is an upper bound)',
		},
		samples: [], errors: [],
	}
	for (let run = 0; run < runs; run++) {
		const runDir = join(rawDir, `run-${run + 1}`)
		const sample = { run: run + 1 }
		log(`run ${run + 1}: preparing ${runDir}`)
		let hostChild = null, idePid = null, hostPid = null
		try {
			const profileDir = prepareProfile(runDir)
			setRunEnv(runDir)
			const { installPrepare } = await import('file:///' + join(pluginRoot, 'src', 'adapters', 'runtime', 'install-prepare.ts').replaceAll('\\', '/'))
			const installed = await installPrepare({ pluginRoot, appDir })
			if (!installed.ok) throw new Error(`installPrepare failed: ${installed.error}`)
			log(`run ${run + 1}: installPrepare ok runtime=${installed.stamp.runtimeDir}`)
			hostChild = startHostPeer(runDir, profileDir)
			sample.hostChildPid = hostChild.pid
			const endpoint = await waitForHostEndpoint(runDir)
			sample.hostEndpoint = { port: endpoint.port, pid: endpoint.pid, peerId: endpoint.peerId }
			hostPid = endpoint.pid ?? hostChild.pid
			const alive = await waitFor(() => pidAlive(hostPid), 15000, 300)
			if (!alive.value) throw new Error('host peer not alive')
			log(`run ${run + 1}: host peer pid=${hostPid} port=${endpoint.port}`)
			const cdpPort = await freePort(9300 + run * 10)
			process.env.DSH_IDE_CDP = String(cdpPort)
			sample.cdpPort = cdpPort
			const { launch } = await import('file:///' + join(pluginRoot, 'src', 'adapters', 'runtime', 'launch.ts').replaceAll('\\', '/'))
			const t0 = Date.now()
			const started = await launch({ stamp: installed.stamp, extraArgs: [repoRoot], existingIdePid: null, kind: 'cold', trackIde: () => {} })
			idePid = started.pid
			sample.idePid = idePid
			sample.launchT0 = new Date(t0).toISOString()
			log(`run ${run + 1}: launched IDE pid=${idePid} cdp=${cdpPort}`)
			const ready = await waitFor(async () => (await cdpEval(cdpPort, 'document.readyState')) === 'complete', 90000, 250)
			sample.windowReadyMs = ready.value ? Date.now() - t0 : null
			if (!ready.value) sample.windowReadyError = 'not ready within 90s'
			const usable = await waitFor(async () => parseUsable(await cdpEval(cdpPort, USABLE_EXPR)), 120000, 500)
			sample.dshUsableMs = usable.value ? Date.now() - t0 : null
			sample.usable = usable.value
			if (!usable.value) sample.usableError = 'DSH surface not usable within 120s'
			log(`run ${run + 1}: ready=${sample.windowReadyMs}ms usable=${sample.dshUsableMs}ms usable=${JSON.stringify(usable.value)}`)
			if (!usable.value) throw new Error(sample.usableError)
			// Live context + boot payload sizes (token group).
			try {
				const ctxRaw = await cdpEval(cdpPort, `(async () => { try { const f = window.__DSH_IDE__ && window.__DSH_IDE__.getEditorContext; if (typeof f !== 'function') return JSON.stringify({ available: false }); const v = await f.call(window.__DSH_IDE__); return JSON.stringify({ available: true, value: v }); } catch (e) { return JSON.stringify({ available: false, error: String(e && e.message || e) }); } })()`, 20000)
				sample.editorContext = ctxRaw ? JSON.parse(ctxRaw) : { available: false }
				const bootRaw = await cdpEval(cdpPort, `JSON.stringify((() => { const size = (v) => { try { if (v === undefined) return null; const s = typeof v === 'string' ? v : JSON.stringify(v); return s ? s.length : 0; } catch { return null } }; return { boot: size(window.__DSH_BOOT__), bootReady: size(window.__DSH_BOOT_READY__), transport: size(window.__DSH_TRANSPORT__), dshDesktopBoot: size(window.dshDesktopBoot), ide: size(window.__DSH_IDE__), globals: Object.keys(window).filter(k => /^__DSH|^dsh/i.test(k)) }; })())`, 15000)
				sample.bootPayloadChars = bootRaw ? JSON.parse(bootRaw) : null
			} catch (error) { sample.contextCaptureError = String(error?.message ?? error) }
			await sleep(settleSeconds * 1000)
			sample.ideSteady = await treeMetrics(idePid)
			sample.hostSteady = await treeMetrics(hostPid)
			sample.idleCpu = await idleCpu(idePid, idleSeconds)
			sample.hostIdleCpu = await idleCpu(hostPid, idleSeconds)
			sample.ideIdleWorkingSetBytes = (await treeMetrics(idePid)).workingSetBytes
			sample.hostIdleWorkingSetBytes = (await treeMetrics(hostPid)).workingSetBytes
			// AO-2 whole-stack sample: IDE + isolated Host peer + the real running Desktop host app tree.
			try {
				sample.wholeStack = await wholeStackMetrics({ idePid, hostPid })
				const desktopPids = sample.wholeStack.desktopAppRows.map((r) => r.pid)
				sample.wholeStack.desktopApp.idleCpu = await idleCpuPids(desktopPids, idleSeconds)
				const dCpu = sample.wholeStack.desktopApp.idleCpu?.percentOfOneCore ?? null
				const ideCpu = sample.idleCpu?.percentOfOneCore ?? null
				const hostCpu = sample.hostIdleCpu?.percentOfOneCore ?? null
				sample.wholeIdle = {
					workingSetBytes: sample.ideSteady.workingSetBytes + sample.hostSteady.workingSetBytes + sample.wholeStack.desktopApp.workingSetBytes,
					processCount: sample.ideSteady.count + sample.hostSteady.count + sample.wholeStack.desktopApp.processCount,
					handles: sample.ideSteady.handles + sample.hostSteady.handles + sample.wholeStack.desktopApp.handles,
					idleCpuPercentOfOneCore: ideCpu !== null && hostCpu !== null ? Math.round((ideCpu + hostCpu + (dCpu ?? 0)) * 100) / 100 : null,
					desktopAppProcessCount: sample.wholeStack.desktopApp.processCount,
					desktopAppWorkingSetBytes: sample.wholeStack.desktopApp.workingSetBytes,
					desktopAppHandles: sample.wholeStack.desktopApp.handles,
					desktopAppIdleCpuPercentOfOneCore: dCpu,
					desktopAppRoots: sample.wholeStack.desktopAppRoots,
					productEstimate: {
						processCount: sample.ideSteady.count + sample.wholeStack.desktopApp.processCount,
						workingSetBytes: sample.ideSteady.workingSetBytes + sample.wholeStack.desktopApp.workingSetBytes,
						handles: sample.ideSteady.handles + sample.wholeStack.desktopApp.handles,
					},
				}
				log(`run ${run + 1}: whole=${sample.wholeIdle.processCount} procs ws=${sample.wholeIdle.workingSetBytes} handles=${sample.wholeIdle.handles} cpu=${sample.wholeIdle.idleCpuPercentOfOneCore}% (desktopApp=${sample.wholeStack.desktopApp.processCount} procs ws=${sample.wholeStack.desktopApp.workingSetBytes} roots=${JSON.stringify(sample.wholeStack.desktopAppRoots)}; peer=${sample.wholeStack.hostPeer.processCount} procs)`)
			} catch (error) {
				sample.wholeStackError = String(error?.message ?? error)
				log(`run ${run + 1}: wholeStack capture failed: ${sample.wholeStackError}`)
			}
			log(`run ${run + 1}: ideTree=${sample.ideSteady.count} hostTree=${sample.hostSteady.count} ideWS=${sample.ideSteady.workingSetBytes} handles=${sample.ideSteady.handles} idleCpu=${sample.idleCpu.percentOfOneCore}% hostIdleCpu=${sample.hostIdleCpu.percentOfOneCore}%`)
			if (driftSeconds > 0 && run < driftRuns) {
				sample.drift = { windowSeconds: driftSeconds, points: [] }
				const before = await treeMetrics(idePid); const beforeHost = await treeMetrics(hostPid)
				const hostBefore = beforeHost
				const tA = Date.now(); const rows = (await import('file:///' + join(pluginRoot, 'src', 'adapters', 'runtime', 'process-control.ts').replaceAll('\\', '/'))).observeProcessTree
				const treeRowsA = await rows(idePid); const treeRowsH = await rows(hostPid)
				const { psTable } = await import('./dsh-opt-env.mjs')
				const cpuA = psTable(treeRowsA.map(r => r.pid)); const hcpuA = psTable(treeRowsH.map(r => r.pid))
				const stepMs = 30_000
				for (let waited = 0; waited < driftSeconds * 1000; waited += Math.min(stepMs, driftSeconds * 1000 - waited)) {
					await sleep(Math.min(stepMs, driftSeconds * 1000 - waited))
					const m = await treeMetrics(idePid); const h = await treeMetrics(hostPid)
					sample.drift.points.push({ atSeconds: Math.round((Date.now() - tA) / 100) / 10, ideProcesses: m.count, ideWorkingSetBytes: m.workingSetBytes, ideHandles: m.handles, hostProcesses: h.count, hostWorkingSetBytes: h.workingSetBytes, hostHandles: h.handles })
					log(`run ${run + 1}: drift +${Math.round((Date.now() - tA) / 1000)}s ideWS=${m.workingSetBytes} ideHandles=${m.handles} ideProcs=${m.count} hostWS=${h.workingSetBytes} hostProcs=${h.count}`)
				}
				const elapsed = (Date.now() - tA) / 1000
				const tableB = psTable((await rows(idePid)).map(r => r.pid)); const htableB = psTable((await rows(hostPid)).map(r => r.pid))
				let delta = 0; for (const [p, rb] of tableB) { const ra = cpuA.get(p); if (ra && typeof rb.CPU === 'number' && typeof ra.CPU === 'number') delta += rb.CPU - ra.CPU }
				let hdelta = 0; for (const [p, rb] of htableB) { const ra = hcpuA.get(p); if (ra && typeof rb.CPU === 'number' && typeof ra.CPU === 'number') hdelta += rb.CPU - ra.CPU }
				const after = await treeMetrics(idePid); const afterHost = await treeMetrics(hostPid)
				sample.drift.summary = {
					ideWorkingSetDeltaBytes: after.workingSetBytes - before.workingSetBytes,
					ideHandlesDelta: after.handles - before.handles,
					ideProcessesDelta: after.count - before.count,
					hostWorkingSetDeltaBytes: afterHost.workingSetBytes - hostBefore.workingSetBytes,
					hostHandlesDelta: afterHost.handles - hostBefore.handles,
					hostProcessesDelta: afterHost.count - hostBefore.count,
					ideIdleCpuPercentOfOneCore: elapsed > 0 ? Math.round(delta / elapsed * 10000) / 100 : null,
					hostIdleCpuPercentOfOneCore: elapsed > 0 ? Math.round(hdelta / elapsed * 10000) / 100 : null,
					elapsedSeconds: Math.round(elapsed * 10) / 10,
				}
				log(`run ${run + 1}: drift summary ${JSON.stringify(sample.drift.summary)}`)
			}
			if (multiWindow && run === runs - 1) {
				sample.multiWindow = {}
				const beforePages = (await workbenchPages(cdpPort)).length
				const before = await treeMetrics(idePid)
				sample.multiWindow.before = { pages: beforePages, ideProcesses: before.count, ideWorkingSetBytes: before.workingSetBytes, ideHandles: before.handles }
				const started2 = await launch({ stamp: installed.stamp, extraArgs: ['--new-window'], existingIdePid: idePid, kind: 'cold', trackIde: () => {} })
				sample.multiWindow.secondLaunch = { pid: started2.pid, reused: started2.reused, kind: started2.kind, earlyExit: started2.earlyExit }
				const two = await waitFor(async () => { const p = await workbenchPages(cdpPort); return p.length >= 2 ? p : null }, 60000, 500)
				sample.multiWindow.pagesAfter = two.value ? two.value.length : (await workbenchPages(cdpPort)).length
				if (two.value) {
					let usable2 = null
					for (const p of two.value) {
						const r = await waitFor(async () => parseUsable(await cdpEvalOn(p.webSocketDebuggerUrl, USABLE_EXPR)), 60000, 500)
						const isUsable = !!r.value
						if (p.webSocketDebuggerUrl !== (await workbenchPages(cdpPort))[0]?.webSocketDebuggerUrl) usable2 = { usable: isUsable, ms: r.ms, title: p.title, url: p.url }
					}
					sample.multiWindow.secondWindow = usable2
					await sleep(settleSeconds * 1000)
					const m = await treeMetrics(idePid)
					sample.multiWindow.withTwo = { pages: (await workbenchPages(cdpPort)).length, ideProcesses: m.count, ideWorkingSetBytes: m.workingSetBytes, ideHandles: m.handles }
					// Close only the second window from its own page.
					const pages = await workbenchPages(cdpPort)
					const primary = pages.find(p => p.title && pages.indexOf(p) === 0)
					const second = pages.find(p => p !== primary)
					if (second) { await cdpEvalOn(second.webSocketDebuggerUrl, 'window.close(); true', 5000) }
					const back = await waitFor(async () => { const p = await workbenchPages(cdpPort); return p.length === 1 ? p : null }, 20000, 500)
					sample.multiWindow.afterClose = { pages: (await workbenchPages(cdpPort)).length, closedBackToOne: !!back.value }
					await sleep(3000)
					const a = await treeMetrics(idePid)
					sample.multiWindow.afterClose.ideProcesses = a.count; sample.multiWindow.afterClose.ideWorkingSetBytes = a.workingSetBytes; sample.multiWindow.afterClose.ideHandles = a.handles
					log(`run ${run + 1}: multiWindow ${JSON.stringify(sample.multiWindow)}`)
				} else {
					sample.multiWindow.error = 'second workbench page did not appear within 60s'
					report.errors.push(`run ${run + 1}: multiWindow second page missing`)
				}
			}
		} catch (error) {
			sample.error = error instanceof Error ? error.stack ?? error.message : String(error)
			report.errors.push(`run ${run + 1}: ${error instanceof Error ? error.message : String(error)}`)
			log(`run ${run + 1}: ERROR ${sample.error}`)
		} finally {
			if (idePid) {
				try { killTree(idePid) } catch { /* ignore */ }
				const gone = await waitFor(() => !pidAlive(idePid), 15000, 500)
				sample.ideClosed = !!gone.value
				log(`run ${run + 1}: IDE closed=${sample.ideClosed}`)
			}
			if (hostChild) {
				try { hostChild.send({ type: 'shutdown' }) } catch { /* ignore */ }
				const gone = await waitFor(() => !pidAlive(hostPid ?? hostChild.pid), 15000, 500)
				if (!gone.value) { killTree(hostPid ?? hostChild.pid); await waitFor(() => !pidAlive(hostPid ?? hostChild.pid), 10000, 500) }
				sample.hostClosed = !pidAlive(hostPid ?? hostChild.pid)
				log(`run ${run + 1}: host closed=${sample.hostClosed}`)
			}
			for (const k of ['DSH_IDE_CDP']) delete process.env[k]
		}
		report.samples.push(sample)
		writeFileSync(join(rawDir, `run-${run + 1}.json`), JSON.stringify(sample, null, 2) + '\n')
	}
	const okSamples = report.samples.filter((s) => typeof s.dshUsableMs === 'number')
	report.medians = {
		windowReadyMs: median(report.samples.map((s) => s.windowReadyMs)),
		dshUsableMs: median(okSamples.map((s) => s.dshUsableMs)),
		ideProcessCount: median(report.samples.map((s) => s.ideSteady?.count)),
		hostProcessCount: median(report.samples.map((s) => s.hostSteady?.count)),
		ideWorkingSetBytes: median(report.samples.map((s) => s.ideSteady?.workingSetBytes)),
		hostWorkingSetBytes: median(report.samples.map((s) => s.hostSteady?.workingSetBytes)),
		ideHandles: median(report.samples.map((s) => s.ideSteady?.handles)),
		hostHandles: median(report.samples.map((s) => s.hostSteady?.handles)),
		idleCpuPercentOfOneCore: median(report.samples.map((s) => s.idleCpu?.percentOfOneCore)),
		hostIdleCpuPercentOfOneCore: median(report.samples.map((s) => s.hostIdleCpu?.percentOfOneCore)),
		ideIdleWorkingSetBytes: median(report.samples.map((s) => s.ideIdleWorkingSetBytes)),
		hostIdleWorkingSetBytes: median(report.samples.map((s) => s.hostIdleWorkingSetBytes)),
		// AO-2 whole-stack medians (null when a run did not capture the whole-stack sample).
		desktopAppProcessCount: median(report.samples.map((s) => s.wholeIdle?.desktopAppProcessCount)),
		desktopAppWorkingSetBytes: median(report.samples.map((s) => s.wholeIdle?.desktopAppWorkingSetBytes)),
		desktopAppHandles: median(report.samples.map((s) => s.wholeIdle?.desktopAppHandles)),
		desktopAppIdleCpuPercentOfOneCore: median(report.samples.map((s) => s.wholeIdle?.desktopAppIdleCpuPercentOfOneCore)),
		desktopAppRoots: [...new Set(report.samples.flatMap((s) => s.wholeIdle?.desktopAppRoots ?? []))],
		wholeProcessCount: median(report.samples.map((s) => s.wholeIdle?.processCount)),
		wholeWorkingSetBytes: median(report.samples.map((s) => s.wholeIdle?.workingSetBytes)),
		wholeHandles: median(report.samples.map((s) => s.wholeIdle?.handles)),
		wholeIdleCpuPercentOfOneCore: median(report.samples.map((s) => s.wholeIdle?.idleCpuPercentOfOneCore)),
		wholeProductEstimateProcessCount: median(report.samples.map((s) => s.wholeIdle?.productEstimate?.processCount)),
		wholeProductEstimateWorkingSetBytes: median(report.samples.map((s) => s.wholeIdle?.productEstimate?.workingSetBytes)),
		wholeProductEstimateHandles: median(report.samples.map((s) => s.wholeIdle?.productEstimate?.handles)),
	}
	report.ok = report.errors.length === 0 && report.samples.length === runs && report.samples.every((s) => typeof s.dshUsableMs === 'number')
	writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
	log(`DONE ok=${report.ok} medians=${JSON.stringify(report.medians)} errors=${JSON.stringify(report.errors)}`)
	console.log(JSON.stringify({ ok: report.ok, medians: report.medians, errors: report.errors }, null, 2))
	process.exit(report.ok ? 0 : 1)
}
main().catch((error) => { log(`FATAL ${error?.stack ?? error}`); process.exit(1) })
