/**
 * Process half of: DSH open-in-app × VS Code open-folder.
 *
 * open-in-app: `spawn(exe, […args, path])` detached + launchWatchMs.
 * VS Code: trailing folder arg + single-instance lock on `--user-data-dir`.
 * Env: scrubbedParentEnv (when resolvable) + strip ELECTRON_* + DSH_PARENT_PID.
 */
import { spawn } from 'node:child_process'
import { join, resolve } from 'node:path'
import { EXE_NAME, borrowBinaries, ensureRuntime, ensureVSCodeApp, runtimeDir, stateRoot } from './runtime.mjs'
import { fixOutInChild } from './fix-out.mjs'
import { isProcessAlive, trackFocusPid, trackIde } from './lifecycle.mjs'
import { ideLaunchEnv, loadScrubbedParentEnv } from './scrub-env.mjs'

/** Early-failure watch window (same role as open-in-app `launchWatchMs`). */
const DEFAULT_LAUNCH_WATCH_MS = 1000

let scrubbedParentEnvPromise

/**
 * Detached spawn with an open-in-app-style watch window:
 * - still running when the window closes → launched (unref, keep living)
 * - exit 0 inside the window → launched (single-instance handoff)
 * - error / nonzero exit → reject
 */
function spawnWatched(exe, args, { cwd, env, watchMs, windowsHide = false }) {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(exe, args, {
			cwd,
			detached: true,
			stdio: 'ignore',
			windowsHide,
			env,
		})
		let settled = false
		const settle = (outcome) => {
			if (settled) return
			settled = true
			clearTimeout(watch)
			child.unref()
			outcome()
		}
		const watch = setTimeout(() => {
			settle(() => resolvePromise({ pid: child.pid, earlyExit: false }))
		}, watchMs)
		child.on('error', (error) => {
			settle(() => reject(error))
		})
		child.on('exit', (code, signalName) => {
			if (code === 0) {
				settle(() => resolvePromise({ pid: child.pid, earlyExit: true }))
			} else {
				settle(() => reject(new Error(`launcher exited with code ${String(code)}, signal ${String(signalName)}`)))
			}
		})
	})
}

/**
 * Start VS Code on the runtime copy. The executable is the DSH build, so it loads
 * `<runtime>/resources/app` — the compiled VS Code application — with its own user data.
 *
 * Same handoff shape as open-in-app `launchDetachedApp`, plus Host parent binding.
 */
export async function launchVSCode({
	runtimeDir: dir,
	userDataDir,
	extensionsDir,
	extraArgs = [],
	parentPid = process.pid,
	watchMs = DEFAULT_LAUNCH_WATCH_MS,
}) {
	const exe = join(dir, EXE_NAME)
	const args = [
		`--user-data-dir=${resolve(userDataDir)}`,
		`--extensions-dir=${resolve(extensionsDir)}`,
		`--dsh-parent-pid=${parentPid}`,
		// Local harness folders are trusted content; skip Restricted Mode chrome.
		'--disable-workspace-trust',
		...extraArgs,
	]
	scrubbedParentEnvPromise ??= loadScrubbedParentEnv()
	const scrubbedParentEnv = await scrubbedParentEnvPromise
	const started = await spawnWatched(exe, args, {
		cwd: dir,
		env: ideLaunchEnv(scrubbedParentEnv, parentPid),
		watchMs,
	})
	trackIde(started.pid)
	return { pid: started.pid, exe, args, parentPid, earlyExit: started.earlyExit }
}

/**
 * Materialize runtime + app junction (+ borrow / fixOut on cold start).
 * Focusing a live IDE skips borrow + fixOut — first cold launch already did both.
 * fixOut runs in a child process so the Host door stays responsive.
 */
export async function prepare({ root, version, appDir, skipOutFix = false }) {
	const runtime = ensureRuntime({ root, version })
	const app = ensureVSCodeApp(runtime.dir, appDir)
	const borrowed = skipOutFix ? [] : borrowBinaries({ root, appDir })
	const outFixes = skipOutFix ? [] : await fixOutInChild({ appDir })
	return {
		runtime,
		app,
		borrowed,
		outFixes,
		userDataDir: join(stateRoot(), 'vscode-data'),
		extensionsDir: join(stateRoot(), 'vscode-extensions'),
	}
}

/**
 * Open (or focus) a workspace folder in this plugin's IDE.
 * Passing `extraArgs` with the absolute folder path mirrors open-in-app's
 * `launchArgs(..., path)` append — VS Code single-instance then focuses or creates.
 */
export async function launch({
	root,
	version,
	appDir,
	extraArgs = [],
	existingIdePid = null,
	parentPid = process.pid,
	watchMs = DEFAULT_LAUNCH_WATCH_MS,
}) {
	const reuse = !!(existingIdePid && isProcessAlive(existingIdePid))
	if (existingIdePid && !reuse) {
		trackIde(null)
	}

	const prepared = await prepare({ root, version, appDir, skipOutFix: reuse })
	const started = await launchVSCode({
		runtimeDir: prepared.runtime.dir,
		userDataDir: prepared.userDataDir,
		extensionsDir: prepared.extensionsDir,
		extraArgs,
		parentPid,
		watchMs,
	})

	if (reuse) {
		trackIde(existingIdePid)
		trackFocusPid(started.pid)
		return {
			...prepared,
			...started,
			pid: existingIdePid,
			focusPid: started.pid,
			reused: true,
		}
	}

	return { ...prepared, ...started, reused: false }
}

export { runtimeDir, stateRoot, DEFAULT_LAUNCH_WATCH_MS }
