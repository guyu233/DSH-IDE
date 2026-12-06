/**
 * IDE process lifetime bound to the DSH (DeepSeek Harness) host.
 *
 * Root problem we fix: launch used to spawn a fully detached Electron child and
 * never reap it. When Harness exited, the IDE tree kept running and held locks
 * on `%LOCALAPPDATA%\dsh-ide\vscode-data` and hardlinked runtime binaries.
 *
 * Contract:
 * - Host tracks the IDE root PID.
 * - On host unload / process exit, kill the IDE process tree and clear the door endpoint.
 * - IDE also watches `DSH_PARENT_PID` / `--dsh-parent-pid` and self-exits when Host is gone
 *   (covers force-kill / crash where Cordis dispose never runs).
 */

import { spawn, spawnSync } from 'node:child_process'
import { trace } from './trace.mjs'

let idePid = null
/** Short-lived focus helper PIDs from single-instance re-spawns. */
const focusPids = new Set()
let hooksInstalled = false
let activeExitHandler = null
let lastExitHandler = null

export function getIdePid() {
	return idePid
}

export function trackIde(pid) {
	idePid = typeof pid === 'number' && pid > 0 ? pid : null
	if (idePid) {
		trace(`lifecycle track idePid=${idePid}`)
	}
}

/**
 * Remember a short-lived CLI/second-instance helper. Do NOT taskkill it —
 * VS Code's claimInstance handoff exits on its own; force-killing mid-handoff
 * flashes cascading windows and can wake Host pollers into a respawn loop.
 */
export function trackFocusPid(pid) {
	if (typeof pid === 'number' && pid > 0) {
		focusPids.add(pid)
		trace(`lifecycle track focusPid=${pid} (no-reap)`)
		setTimeout(() => {
			focusPids.delete(pid)
		}, 8000).unref?.()
	}
}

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
 * Force-kill the IDE process tree. On Windows this is `taskkill /T /F`.
 * Safe to call when the pid is already gone.
 */
export function killIdeTree(pid = idePid, reason = 'teardown') {
	if (pid === idePid || pid === undefined || pid === null) {
		for (const focusPid of [...focusPids]) {
			focusPids.delete(focusPid)
			if (focusPid !== idePid) {
				killIdeTree(focusPid, `${reason}-focus`)
			}
		}
	}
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
			};
			if (reason === 'host-exit') {
				spawnSync('taskkill', ['/T', '/F', '/PID', String(target)], { ...options, timeout: 2500 });
			} else {
				const child = spawn('taskkill', ['/T', '/F', '/PID', String(target)], { ...options, detached: true });
				child.unref?.();
			}
		} else {
			try {
				process.kill(-target, 'SIGTERM')
			} catch {
				try {
					process.kill(target, 'SIGTERM')
				} catch {}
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
					} catch {}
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
export function installHostExitHooks(onExit) {
	activeExitHandler = onExit
	const release = () => {
		if (activeExitHandler === onExit) activeExitHandler = null
	}
	if (hooksInstalled) {
		return release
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

	process.once('exit', () => run('exit'))
	// DSH owns graceful SIGINT/SIGTERM shutdown. This hook only reaps the IDE;
	// it must not force process.exit and must not suppress other signals.
	for (const signal of ['SIGINT', 'SIGTERM']) {
		try {
			process.once(signal, () => run(signal))
		} catch {
			// Some signals are unavailable on Windows Node builds.
		}
	}
	return release
}
