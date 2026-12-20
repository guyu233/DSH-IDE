/**
 * Runtime adapter: OS process-control leaves (W4.1 M2 — ProcessControlPort impl).
 *
 * H22=A+C: Rust Job Object + WM_CLOSE + waitForExit (AsyncTask/AbortSignal) and
 * windows-process-tree observation both participate in every start/stop flow.
 * The parent-PID watchdog and process.once hooks stay here (never in kernel).
 */
import { spawnSync } from 'node:child_process'
import type { ProcessControlPort, ProcessHandle, ProcessTreeObservation } from '../../kernel/ports.ts'
import { trace } from '../../shared/trace.ts'
import { attachJob, closeWindowsForPid, isProcessInJob, killPids, snapshotProcessTree, terminateJob, waitForExitNative } from '../native/control.ts'

export function isProcessAlive(pid: number): boolean {
	if (typeof pid !== 'number' || pid <= 0) {
		return false
	}
	try {
		process.kill(pid, 0)
		return true
	} catch (error) {
		return (error as { code?: string })?.code !== 'ESRCH'
	}
}

/** H22 C: snapshot the tree for evidence (start record / pre-kill evidence). */
export async function observeProcessTree(pid: number): Promise<ProcessTreeObservation[]> {
	if (typeof pid !== 'number' || pid <= 0) return []
	return await snapshotProcessTree(pid)
}

/**
 * H22 step 4 force kill: C snapshot (evidence) → Rust TerminateJobObject →
 * wait exit → C rescan 0 residual → Rust killPids for any detached pid
 * (IsProcessInJob false) that C still lists.
 */
export async function forceKillTreeAsync(pid: number, reason = 'kill-step'): Promise<boolean> {
	const target = typeof pid === 'number' && pid > 0 ? pid : null
	if (!target) return false
	if (!isProcessAlive(target)) return false
	const before = await snapshotProcessTree(target)
	trace(`lifecycle kill forceKillTree pid=${target} reason=${reason} tree=${before.length} observed=${before.map((row) => row.pid + ':' + row.name).join(',')}`)
	const terminated = terminateJob(target)
	trace(`lifecycle kill TerminateJobObject pid=${target} ok=${terminated}`)
	let exited = await waitForExitNative(target)
	if (exited === null) exited = await waitForPidExit(target)
	if (exited !== true && isProcessAlive(target)) {
		try {
			process.kill(target, 'SIGKILL')
		} catch { /* already gone */ }
		await waitForPidExit(target)
	}
	// C rescan: any pid from the pre-kill tree still alive and NOT in our Job is detached → kill by list.
	const after = await snapshotProcessTree(target)
	const known = new Set(before.map((row) => row.pid))
	const detached: number[] = []
	for (const row of after) {
		if (!isProcessAlive(row.pid)) continue
		if (known.has(row.pid) || row.pid === target) {
			if (isProcessInJob(row.pid) === false) detached.push(row.pid)
		}
	}
	if (detached.length > 0) {
		const killed = killPids(detached)
		trace(`lifecycle kill detached pid list=${detached.join(',')} killed=${killed}`)
	}
	const residual = await snapshotProcessTree(target)
	trace(`lifecycle kill residual after pid=${target} count=${residual.length} ok=${residual.length === 0}`)
	return true
}

/** Synchronous wrapper (port contract): kicks the Job kill and reports whether the pid was live. */
export function forceKillTree(pid: number, reason = 'kill-step'): boolean {
	const target = typeof pid === 'number' && pid > 0 ? pid : null
	if (!target) return false
	if (!isProcessAlive(target)) return false
	trace(`lifecycle kill forceKillTree pid=${target} reason=${reason}`)
	try {
		if (process.platform === 'win32') {
			// Job Object first (kernel-level whole-group reap), taskkill only if the Job was not attached.
			const job = terminateJob(target)
			if (!job) {
				spawnSync('taskkill', ['/T', '/F', '/PID', String(target)], {
					stdio: 'ignore',
					windowsHide: true,
					timeout: 2500,
				})
			}
		} else {
			try {
				process.kill(-target, 'SIGKILL')
			} catch {
				try {
					process.kill(target, 'SIGKILL')
				} catch { /* gone */ }
			}
		}
		return true
	} catch (error) {
		trace(`lifecycle forceKillTree failed pid=${target}: ${error}`)
		return false
	}
}

export async function waitForPidExit(pid: number, signal?: AbortSignal): Promise<boolean> {
	if (typeof pid !== 'number' || pid <= 0) return true
	// H23=A: native AsyncTask + AbortSignal first (no polling on the event loop).
	const native = await waitForExitNative(pid, signal)
	if (native !== null) return native
	while (isProcessAlive(pid)) {
		if (signal?.aborted) return false
		await new Promise((resolvePromise) => {
			const timer = setTimeout(resolvePromise, 100)
			signal?.addEventListener('abort', () => {
				clearTimeout(timer)
				resolvePromise(undefined)
			}, { once: true })
		})
	}
	return true
}

/**
 * H22 step 3 graceful close: Rust EnumWindows + PostMessageW(WM_CLOSE), then
 * waitForExit (AsyncTask). Falls back to taskkill /PID only when no window was
 * found (e.g. windowless helper), preserving the old leaf's reach.
 */
export function gracefulTerminatePid(pid: number, reason = 'dispose-terminate'): boolean {
	const target = typeof pid === 'number' && pid > 0 ? pid : null
	if (!target || !isProcessAlive(target)) return false
	trace(`lifecycle terminate pid=${target} reason=${reason}`)
	try {
		if (process.platform === 'win32') {
			const windows = closeWindowsForPid(target)
			if (windows === 0) {
				spawnSync('taskkill', ['/PID', String(target)], { stdio: 'ignore', windowsHide: true, timeout: 2500 })
			}
		} else {
			try { process.kill(target, 'SIGTERM') } catch { /* gone */ }
		}
		return true
	} catch (error) {
		trace(`lifecycle terminate failed pid=${target}: ${error}`)
		return false
	}
}

export function createPidHandle(pid: number): ProcessHandle {
	return {
		terminate() {
			gracefulTerminatePid(pid, 'dispose-terminate')
		},
		async waitForExit(signal?: AbortSignal) {
			return waitForPidExit(pid, signal)
		},
	}
}

/** Build the ProcessControlPort implementation (per-lifecycle hook closure). */
export function createProcessControl(): ProcessControlPort {
	let hooksInstalled = false
	let activeExitHandler: any = null
	let lastExitHandler: any = null
	let installedListeners: Array<{ signal: string, listener: (arg?: unknown) => void }> = []

	function installHostExitHooks(onExit: (signal?: string) => void): () => void {
		activeExitHandler = onExit
		if (hooksInstalled) {
			return () => {
				if (activeExitHandler === onExit) activeExitHandler = null
				if (activeExitHandler === null) removeProcessHooks()
			}
		}
		hooksInstalled = true

		const run = (signal?: string) => {
			const handler = activeExitHandler
			if (handler === null || handler === lastExitHandler) return
			lastExitHandler = handler
			trace(`lifecycle host exit hook signal=${signal ?? 'exit'}`)
			try {
				handler(signal)
			} catch (error) {
				trace(`lifecycle host exit hook error: ${error}`)
			}
		}

		installedListeners = []
		const add = (signal: string, listener: (arg?: unknown) => void) => {
			process.once(signal as any, listener)
			installedListeners.push({ signal, listener })
		}
		add('exit', () => run('exit'))
		for (const signal of ['SIGINT', 'SIGTERM']) {
			try {
				add(signal, () => run(signal))
			} catch {
				// Some signals are unavailable on Windows Node builds.
			}
		}
		return () => {
			if (activeExitHandler === onExit) activeExitHandler = null
			if (activeExitHandler === null) removeProcessHooks()
		}
	}

	function removeProcessHooks() {
		for (const { signal, listener } of installedListeners.splice(0)) {
			try {
				process.removeListener(signal as any, listener)
			} catch {
				/* already gone */
			}
		}
		hooksInstalled = false
		lastExitHandler = null
	}

	return {
		isAlive: isProcessAlive,
		gracefulTerminate: gracefulTerminatePid,
		forceKillTree,
		waitForExit: waitForPidExit,
		createHandle: createPidHandle,
		installHostExitHooks,
		attachJob,
		observeTree: observeProcessTree,
	}
}
