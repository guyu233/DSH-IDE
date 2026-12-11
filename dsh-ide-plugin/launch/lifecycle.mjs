/**
 * IDE process lifetime bound to the DSH (DeepSeek Harness) host.
 *
 * Root problem we fix: launch used to spawn a fully detached Electron child and
 * never reap it. When Harness exited, the IDE tree kept running and held locks
 * on `%LOCALAPPDATA%\dsh-ide\vscode-data` and hardlinked runtime binaries.
 *
 * Contract:
 * - Host tracks the IDE root PID (`code.lock` primary).
 * - On host unload / process exit, kill that IDE process tree.
 * - CLI second-instance helpers are not tracked: they exit after IPC handoff.
 * - IDE also watches `DSH_PARENT_PID` / `--dsh-parent-pid` and self-exits when Host is gone
 *   (covers force-kill / crash where Cordis dispose never runs).
 *
 * Endpoint file clear belongs to Peer, not Launch.
 */

import { spawn, spawnSync } from 'node:child_process'
import { trace } from '../shared/trace.mjs'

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

/**
 * Create an isolated IDE lifecycle. Every mutable slot lives in this closure,
 * so two controllers cannot reap each other's PID or uninstall each other's
 * process hooks.
 */
export function createLifecycle() {
	let idePid = null
	let hooksInstalled = false
	let activeExitHandler = null
	let lastExitHandler = null
	/** @type {Array<{ signal: string, listener: (arg?: unknown) => void }>} */
	let installedListeners = []

	function getIdePid() {
		return idePid
	}

	function trackIde(pid) {
		idePid = typeof pid === 'number' && pid > 0 ? pid : null
		if (idePid) {
			trace(`lifecycle track idePid=${idePid}`)
		}
	}

	/**
	 * Force-kill the IDE process tree. On Windows this is `taskkill /T /F`.
	 * Safe to call when the pid is already gone.
	 */
	function killIdeTree(pid = api.getIdePid(), reason = 'teardown') {
		const target = typeof pid === 'number' && pid > 0 ? pid : null
		if (!target) {
			idePid = null
			return false
		}
		if (!isProcessAlive(target)) {
			trace(`lifecycle kill skip (dead) idePid=${target} reason=${reason}`)
			if (idePid === target) {
				idePid = null
			}
			return false
		}

		trace(`lifecycle kill idePid=${target} reason=${reason}`)
		try {
			if (process.platform === 'win32') {
				// Synchronous in 'exit'; asynchronous during normal plugin disposal.
				const options = {
					stdio: 'ignore',
					windowsHide: true,
				}
				if (reason === 'host-exit') {
					spawnSync('taskkill', ['/T', '/F', '/PID', String(target)], { ...options, timeout: 2500 })
				} else {
					const child = spawn('taskkill', ['/T', '/F', '/PID', String(target)], { ...options, detached: true })
					child.unref?.()
				}
			} else {
				try {
					process.kill(-target, 'SIGTERM')
				} catch {
					try {
						process.kill(target, 'SIGTERM')
					} catch { }
				}
				setTimeout(() => {
					if (!isProcessAlive(target)) {
						return
					}
					try {
						process.kill(-target, 'SIGKILL')
					} catch {
						try {
							process.kill(target, 'SIGKILL')
						} catch { }
					}
				}, 2000).unref?.()
			}
		} catch (error) {
			trace(`lifecycle kill failed idePid=${target}: ${error}`)
		}

		if (idePid === target) {
			idePid = null
		}
		return true
	}

	/**
	 * Install once-only hooks so a Harness crash / SIGTERM / window close still
	 * reaps the IDE even when Cordis never runs plugin dispose.
	 */
	function installHostExitHooks(onExit) {
		activeExitHandler = onExit
		if (hooksInstalled) {
			return () => {
				if (activeExitHandler === onExit) activeExitHandler = null
				if (activeExitHandler === null) removeProcessHooks()
			}
		}
		hooksInstalled = true

		const run = (signal) => {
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
		const add = (signal, listener) => {
			process.once(signal, listener)
			installedListeners.push({ signal, listener })
		}
		add('exit', () => run('exit'))
		// DSH owns graceful SIGINT/SIGTERM shutdown. This hook only reaps the IDE;
		// it must not force process.exit and must not suppress other signals.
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

	/**
	 * Drop every process-level listener this instance added and reset its
	 * once-only guard, so a later enable installs a fresh set.
	 */
	function removeProcessHooks() {
		for (const { signal, listener } of installedListeners.splice(0)) {
			try {
				process.removeListener(signal, listener)
			} catch {
				/* already gone */
			}
		}
		hooksInstalled = false
		lastExitHandler = null
	}

	const api = { getIdePid, trackIde, killIdeTree, installHostExitHooks }
	return api
}
