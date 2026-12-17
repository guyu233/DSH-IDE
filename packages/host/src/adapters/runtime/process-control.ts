/**
 * Runtime adapter: OS process-control leaves (W4.1 M2 — ProcessControlPort impl).
 *
 * taskkill / SIGKILL / process.kill / process.once live HERE, never in kernel.
 */
import { spawnSync } from 'node:child_process'
import type { ProcessControlPort, ProcessHandle } from '../../kernel/ports.ts'
import { trace } from '../../shared/trace.ts'

export function isProcessAlive(pid) {
	if (typeof pid !== 'number' || pid <= 0) {
		return false
	}
	try {
		process.kill(pid, 0)
		return true
	} catch (error) {
		return error?.code !== 'ESRCH'
	}
}

export function forceKillTree(pid, reason = 'kill-step') {
	const target = typeof pid === 'number' && pid > 0 ? pid : null
	if (!target) return false
	if (!isProcessAlive(target)) return false
	trace(`lifecycle kill forceKillTree pid=${target} reason=${reason}`)
	try {
		if (process.platform === 'win32') {
			spawnSync('taskkill', ['/T', '/F', '/PID', String(target)], {
				stdio: 'ignore',
				windowsHide: true,
				timeout: 2500,
			})
		} else {
			try {
				process.kill(-target, 'SIGKILL')
			} catch {
				try {
					process.kill(target, 'SIGKILL')
				} catch { }
			}
		}
		return true
	} catch (error) {
		trace(`lifecycle forceKillTree failed pid=${target}: ${error}`)
		return false
	}
}

export async function waitForPidExit(pid, signal) {
	if (typeof pid !== 'number' || pid <= 0) return true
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

export function gracefulTerminatePid(pid, reason = 'dispose-terminate') {
	const target = typeof pid === 'number' && pid > 0 ? pid : null
	if (!target || !isProcessAlive(target)) return false
	trace(`lifecycle terminate pid=${target} reason=${reason}`)
	try {
		if (process.platform === 'win32') {
			spawnSync('taskkill', ['/PID', String(target)], { stdio: 'ignore', windowsHide: true, timeout: 2500 })
		} else {
			try { process.kill(target, 'SIGTERM') } catch { }
		}
		return true
	} catch (error) {
		trace(`lifecycle terminate failed pid=${target}: ${error}`)
		return false
	}
}

export function createPidHandle(pid): ProcessHandle {
	return {
		terminate() {
			gracefulTerminatePid(pid, 'dispose-terminate')
		},
		async waitForExit(signal) {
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
	}
}
