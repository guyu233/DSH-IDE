/**
 * Launch DSH-IDE on a borrowed Desktop Electron runtime.
 *
 * Window lifecycle mirrors Cursor / VS Code CLI:
 * - Cold start: one GUI process; track the PID written to `code.lock`.
 * - Already running: invoke via `ELECTRON_RUN_AS_NODE=1 …/out/cli.js` (no Door-side
 *   BrowserWindow). The CLI may spawn a short second instance that IPC-hands off
 *   to the primary and exits — that helper is never recorded as the IDE pid.
 *
 * Do not treat a second-instance helper's pid as the product IDE. That caused
 * flash-window loops: helper exits → Door thinks IDE is dead → spawn again.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { isPackagedAppDir } from './app-dir.mjs'
import {
	EXE_NAME,
	materializeBorrow,
	stateRoot,
} from './borrow/index.mjs'
import { fixOutInChild } from './fix-out.mjs'
import { focusProcessWindows } from './focus-window.mjs'
import { isProcessAlive, trackFocusPid, trackIde } from './lifecycle.mjs'
import { ideLaunchEnv, loadScrubbedParentEnv } from './scrub-env.mjs'
import { trace } from './trace.mjs'

const DEFAULT_LAUNCH_WATCH_MS = 1000
const CODE_LOCK = 'code.lock'
const STDOUT_LOG = join(homedir(), '.dsh', 'dsh-ide-stdout.log')

let scrubbedParentEnvPromise

/**
 * Extra argv for diagnostics — read env at call time so ESM import hoist of
 * this module (before `dsh-launch-debug` assigns `DSH_IDE_*`) still picks up
 * the values Door/scripts set for the spawn.
 */
export function debugLaunchArgs() {
	const args = []
	const logLevel = typeof process.env.DSH_IDE_LOG === 'string' ? process.env.DSH_IDE_LOG.trim() : ''
	if (logLevel) {
		args.push(`--log=${logLevel}`)
	}
	const raw = process.env.DSH_IDE_CDP
	let cdpPort = 0
	if (raw === '1' || raw === 'true') {
		cdpPort = 9229
	} else {
		const n = Number(raw)
		if (Number.isInteger(n) && n > 0) {
			cdpPort = n
		}
	}
	if (cdpPort > 0) {
		args.push(`--remote-debugging-port=${cdpPort}`)
	}
	return args
}

function codeLockPath(userDataDir) {
	return join(userDataDir, CODE_LOCK)
}

/** PID of the primary IDE main process, from `code.lock` when still alive. */
export function readCodeLockPid(userDataDir) {
	try {
		const raw = readFileSync(codeLockPath(userDataDir), 'utf8').trim()
		const pid = Number(raw)
		if (!Number.isInteger(pid) || pid <= 0) return null
		return isProcessAlive(pid) ? pid : null
	} catch {
		return null
	}
}

/**
 * Prefer an explicitly tracked pid; otherwise adopt whoever holds `code.lock`.
 * This is the Cursor/VS Code notion of "the running instance".
 */
export function resolveLiveIdePid(userDataDir, trackedPid = null) {
	if (typeof trackedPid === 'number' && trackedPid > 0 && isProcessAlive(trackedPid)) {
		return trackedPid
	}
	return readCodeLockPid(userDataDir)
}

function waitForCodeLockPid(userDataDir, { preferPid = null, timeoutMs = 5000 } = {}) {
	const started = Date.now()
	return new Promise((resolvePromise) => {
		const tick = () => {
			const locked = readCodeLockPid(userDataDir)
			if (locked) {
				resolvePromise(locked)
				return
			}
			if (preferPid && isProcessAlive(preferPid)) {
				// Lock not written yet; keep waiting until timeout.
			} else if (Date.now() - started >= timeoutMs) {
				resolvePromise(preferPid && isProcessAlive(preferPid) ? preferPid : null)
				return
			}
			if (Date.now() - started >= timeoutMs) {
				resolvePromise(null)
				return
			}
			setTimeout(tick, 100)
		}
		tick()
	})
}

function spawnWatched(exe, args, { cwd, env, watchMs, windowsHide = false }) {
	return new Promise((resolvePromise, reject) => {
		const capture = typeof process.env.DSH_IDE_LOG === 'string' && process.env.DSH_IDE_LOG.trim().length > 0
		let stdio = 'ignore'
		if (capture) {
			mkdirSync(dirname(STDOUT_LOG), { recursive: true })
			const fd = openSync(STDOUT_LOG, 'a')
			stdio = ['ignore', fd, fd]
			trace(`launch stdout → ${STDOUT_LOG}`)
		}
		const child = spawn(exe, args, {
			cwd,
			detached: true,
			stdio,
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

async function buildLaunchEnv(parentPid, borrowEnv, appDir) {
	scrubbedParentEnvPromise ??= loadScrubbedParentEnv()
	const scrubbedParentEnv = await scrubbedParentEnvPromise
	return ideLaunchEnv(scrubbedParentEnv, parentPid, borrowEnv, {
		packaged: !!(appDir && isPackagedAppDir(appDir)),
	})
}

/**
 * Full GUI cold start (first instance). Same shape as open-in-app spawn.
 */
async function launchGui({
	runtimeDir: dir,
	appDir,
	userDataDir,
	extensionsDir,
	extraArgs = [],
	parentPid = process.pid,
	watchMs = DEFAULT_LAUNCH_WATCH_MS,
	borrowEnv = {},
}) {
	const exe = join(dir, EXE_NAME)
	const args = [
		`--user-data-dir=${resolve(userDataDir)}`,
		`--extensions-dir=${resolve(extensionsDir)}`,
		`--dsh-parent-pid=${parentPid}`,
		'--disable-workspace-trust',
		...debugLaunchArgs(),
		...extraArgs,
	]
	const env = await buildLaunchEnv(parentPid, borrowEnv, appDir)
	trace(`launchGui args=${JSON.stringify(args)}`)
	return spawnWatched(exe, args, {
		cwd: dir,
		env,
		watchMs,
	})
}

/**
 * Cursor-shaped focus / open-when-running: Node CLI, no Door-side window.
 * `cursor.cmd` equivalent: ELECTRON_RUN_AS_NODE=1 <exe> out/cli.js …
 */
async function launchViaCli({
	runtimeDir: dir,
	appDir,
	userDataDir,
	extensionsDir,
	extraArgs = [],
	parentPid = process.pid,
	watchMs = DEFAULT_LAUNCH_WATCH_MS,
	borrowEnv = {},
}) {
	const exe = join(dir, EXE_NAME)
	const cliJs = join(appDir, 'out', 'cli.js')
	if (!existsSync(cliJs)) {
		trace(`launch cli.js missing at ${cliJs}; falling back to GUI handoff spawn`)
		return launchGui({
			runtimeDir: dir,
			appDir,
			userDataDir,
			extensionsDir,
			extraArgs,
			parentPid,
			watchMs,
			borrowEnv,
		})
	}
	const args = [
		cliJs,
		`--user-data-dir=${resolve(userDataDir)}`,
		`--extensions-dir=${resolve(extensionsDir)}`,
		'--disable-workspace-trust',
		...debugLaunchArgs(),
		...extraArgs,
	]
	const env = await buildLaunchEnv(parentPid, borrowEnv, appDir)
	// Scrub strips this for GUI children; CLI entry must set it after.
	env.ELECTRON_RUN_AS_NODE = '1'
	trace(`launchCli args=${JSON.stringify(args)}`)
	return spawnWatched(exe, args, {
		cwd: dir,
		env,
		watchMs,
		windowsHide: true,
	})
}

/**
 * @param {{ root: string, version: string, appDir: string, skipMaterialize?: boolean }} options
 * `skipMaterialize` = focus-only reuse: keep prior links/shims, skip fixOut walk.
 */
export async function prepare({ root, version, appDir, skipMaterialize = false }) {
	const borrow = materializeBorrow({
		root,
		version,
		appDir,
		skipMaterialize,
	})
	const outFixes = skipMaterialize ? [] : await fixOutInChild({ appDir })
	return {
		borrow,
		outFixes,
		userDataDir: join(stateRoot(), 'vscode-data'),
		extensionsDir: join(stateRoot(), 'vscode-extensions'),
	}
}

/**
 * @param {{
 *   root: string,
 *   version: string,
 *   appDir: string,
 *   extraArgs?: string[],
 *   existingIdePid?: number | null,
 *   parentPid?: number,
 *   watchMs?: number,
 *   kind?: 'focus' | 'open-folder' | 'cold',
 * }} options
 * `kind` is Cursor Z3t-shaped: focus | open-folder | cold (default: derive from live + extraArgs).
 */
export async function launch({
	root,
	version,
	appDir,
	extraArgs = [],
	existingIdePid = null,
	parentPid = process.pid,
	watchMs = DEFAULT_LAUNCH_WATCH_MS,
	kind = null,
}) {
	const userDataDir = join(stateRoot(), 'vscode-data')
	const livePid = resolveLiveIdePid(userDataDir, existingIdePid)
	const reuse = !!livePid

	if (existingIdePid && !reuse) {
		trackIde(null)
	}

	const decision = kind
		?? (reuse ? (extraArgs.length > 0 ? 'open-folder' : 'focus') : 'cold')

	const prepared = await prepare({
		root,
		version,
		appDir,
		skipMaterialize: decision !== 'cold',
	})

	if (decision === 'focus' || decision === 'open-folder') {
		if (!livePid && decision !== 'cold') {
			// Race: thought live, lock gone — fall through to cold below.
		} else if (livePid && decision === 'focus') {
			// Same-workspace / empty-path: never spawn. Spawning + focus-reap was the
			// multi-window flash loop when Host/Door polled launch every few seconds.
			trackIde(livePid)
			await focusProcessWindows(livePid)
			trace(`launch focus primary=${livePid} spawn=none`)
			return {
				...prepared,
				pid: livePid,
				earlyExit: true,
				focusPid: null,
				reused: true,
				kind: 'focus',
			}
		} else if (livePid) {
			const started = await launchViaCli({
				runtimeDir: prepared.borrow.runtimeDir,
				appDir,
				userDataDir: prepared.userDataDir,
				extensionsDir: prepared.extensionsDir,
				extraArgs,
				parentPid,
				watchMs,
				borrowEnv: prepared.borrow.envOverlay,
			})
			const primary = resolveLiveIdePid(prepared.userDataDir, livePid) ?? livePid
			trackIde(primary)
			if (started.pid && started.pid !== primary) {
				trackFocusPid(started.pid)
			}
			trace(`launch open-folder primary=${primary} helper=${started.pid} earlyExit=${started.earlyExit} args=${extraArgs.length}`)
			return {
				...prepared,
				...started,
				pid: primary,
				focusPid: started.pid,
				reused: true,
				kind: 'open-folder',
			}
		}
	}

	const started = await launchGui({
		runtimeDir: prepared.borrow.runtimeDir,
		appDir,
		userDataDir: prepared.userDataDir,
		extensionsDir: prepared.extensionsDir,
		extraArgs,
		parentPid,
		watchMs,
		borrowEnv: prepared.borrow.envOverlay,
	})

	// Second-instance handoff without a tracked primary: adopt code.lock, do not keep helper pid.
	if (started.earlyExit) {
		const adopted = resolveLiveIdePid(prepared.userDataDir, null)
		if (adopted) {
			trackIde(adopted)
			if (started.pid && started.pid !== adopted) {
				trackFocusPid(started.pid)
			}
			trace(`launch earlyExit adopted primary=${adopted} helper=${started.pid}`)
			return {
				...prepared,
				...started,
				pid: adopted,
				focusPid: started.pid,
				reused: true,
				kind: 'open-folder',
			}
		}
	}

	const locked = await waitForCodeLockPid(prepared.userDataDir, {
		preferPid: started.pid,
		timeoutMs: 5000,
	})
	const primary = locked ?? (isProcessAlive(started.pid) ? started.pid : null)
	if (!primary) {
		trackIde(null)
		throw new Error('IDE process exited before writing code.lock')
	}
	trackIde(primary)
	if (started.pid && started.pid !== primary) {
		trackFocusPid(started.pid)
	}
	trace(`launch cold primary=${primary} spawn=${started.pid}`)
	return {
		...prepared,
		...started,
		pid: primary,
		reused: false,
		kind: 'cold',
	}
}
