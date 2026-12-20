#!/usr/bin/env node
/**
 * H22/H24 — opt-in real-device acceptance (wave 4). NOT in dsh:quality.
 *
 * Isolated real Host env (temp LOCALAPPDATA + DSH_HOME), staged IDE app
 * (packages/host/app) borrowing the installed Desktop runtime:
 *   A. cold start → code.lock pid → Job attach → C initial tree record
 *   B. graceful close → WM_CLOSE → waitForExit(AbortSignal) → C rescan (0 residual)
 *   C. force kill → C pre-kill snapshot → TerminateJobObject → wait → C rescan → detached killPids
 * Writes raw evidence JSON (no fabricated values).
 *
 * Usage: node packages/host/scripts/real-host-acceptance.mjs [--record-dir <dir>]
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const argIdx = process.argv.indexOf('--record-dir')
const recordDir = argIdx >= 0 ? process.argv[argIdx + 1] : join(pluginRoot, '..', '..', '..', 'scripts', '.real-host-out')
const iso = mkdtempSync(join(tmpdir(), 'dsh-real-host-'))
process.env.LOCALAPPDATA = iso
process.env.DSH_HOME = join(iso, 'dsh-home')
process.env.DSH_DESKTOP_DSH_DIR = 'C:\\Users\\xiaow\\AppData\\Local\\Programs\\DeepSeek Harness'
delete process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR

const { installPrepare } = await import('../src/adapters/runtime/install-prepare.ts')
const { launch, resolveLiveIdePid } = await import('../src/adapters/runtime/launch.ts')
const { userDataDir } = await import('../src/adapters/runtime/borrow/paths.ts')
const control = await import('../src/adapters/runtime/process-control.ts')
const native = await import('../src/adapters/native/control.ts')

const evidence = { at: new Date().toISOString(), iso, phases: {}, ok: false, errors: [] }
function save() {
	mkdirSync(recordDir, { recursive: true })
	writeFileSync(join(recordDir, 'real-host-evidence.json'), JSON.stringify(evidence, null, 2) + '\n', 'utf8')
}

const installed = await installPrepare({ pluginRoot, appDir: join(pluginRoot, 'app') })
evidence.phases.install = { ok: installed.ok, error: installed.error ?? null, runtimeDir: installed.stamp?.runtimeDir ?? null, appDir: installed.stamp?.appDir ?? null }
save()
if (!installed.ok) { evidence.errors.push('install failed: ' + installed.error); save(); process.exit(1) }

let firstPid = null
try {
	// ---- A. cold start ------------------------------------------------------
	const trackCalls = []
	const started = await launch({
		stamp: installed.stamp,
		extraArgs: [],
		existingIdePid: null,
		kind: 'cold',
		trackIde: (pid) => trackCalls.push(pid),
	})
	firstPid = started.pid
	const attach = native.attachJob(firstPid)
	const inJob = native.isProcessInJob(firstPid)
	const tree = await control.observeProcessTree(firstPid)
	evidence.phases.start = {
		pid: firstPid,
		kind: started.kind,
		reused: started.reused,
		attachJob: attach,
		isProcessInJob: inJob,
		treeCount: tree.length,
		tree: tree.map((row) => ({ pid: row.pid, ppid: row.ppid, name: row.name, memory: row.memory ?? null, hasCommandLine: typeof row.commandLine === 'string' && row.commandLine.length > 0 })),
		codeLockPid: resolveLiveIdePid(userDataDir(), null),
	}
	save()

	// ---- B. graceful close --------------------------------------------------
	const windows = native.closeWindowsForPid(firstPid)
	const abort = new AbortController()
	const timer = setTimeout(() => abort.abort(), 20_000)
	const exited = await control.waitForPidExit(firstPid, abort.signal)
	clearTimeout(timer)
	const residual = await control.observeProcessTree(firstPid)
	let jobTerminated = false
	if (residual.length > 0) jobTerminated = native.terminateJob(firstPid)
	evidence.phases.gracefulClose = {
		windowsSignaled: windows,
		waitForExit: exited,
		residualAfterClose: residual.length,
		residualPids: residual.map((row) => row.pid),
		jobTerminated,
		aliveAfter: control.isProcessAlive(firstPid),
	}
	save()

	// ---- C. force kill (Job Object whole-group) -----------------------------
	const started2 = await launch({
		stamp: installed.stamp,
		extraArgs: [],
		existingIdePid: null,
		kind: 'cold',
		trackIde: () => {},
	})
	const pid2 = started2.pid
	const attach2 = native.attachJob(pid2)
	const before = await control.observeProcessTree(pid2)
	const terminated = native.terminateJob(pid2)
	const abort2 = new AbortController()
	const timer2 = setTimeout(() => abort2.abort(), 15_000)
	const exited2 = await control.waitForPidExit(pid2, abort2.signal)
	clearTimeout(timer2)
	const after = await control.observeProcessTree(pid2)
	const stillAlive = after.filter((row) => control.isProcessAlive(row.pid))
	const detached = stillAlive.filter((row) => native.isProcessInJob(row.pid) === false).map((row) => row.pid)
	const killedDetached = detached.length > 0 ? native.killPids(detached) : 0
	const finalRescan = await control.observeProcessTree(pid2)
	evidence.phases.forceKill = {
		pid: pid2,
		attachJob: attach2,
		preKillTreeCount: before.length,
		preKillPids: before.map((row) => row.pid),
		terminateJob: terminated,
		waitForExit: exited2,
		residualAfterKill: after.length,
		detachedPids: detached,
		killedDetached,
		finalResidual: finalRescan.length,
		aliveAfter: control.isProcessAlive(pid2),
	}
	save()

	evidence.ok =
		evidence.phases.start.attachJob === true &&
		evidence.phases.start.isProcessInJob === true &&
		evidence.phases.gracefulClose.residualAfterClose === 0 &&
		evidence.phases.gracefulClose.aliveAfter === false &&
		evidence.phases.forceKill.finalResidual === 0 &&
		evidence.phases.forceKill.aliveAfter === false
} catch (error) {
	evidence.errors.push(String(error?.stack ?? error))
	// best-effort cleanup: kill anything we started
	for (const pid of [firstPid].filter((p) => typeof p === 'number')) {
		try { native.terminateJob(pid); native.killPids([pid]) } catch {}
	}
} finally {
	save()
	console.log(JSON.stringify(evidence, null, 2))
	process.exit(evidence.ok ? 0 : 1)
}
