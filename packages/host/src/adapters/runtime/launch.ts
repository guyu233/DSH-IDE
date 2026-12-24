/**
 * γ runtime launch: Install owns borrow; this module only starts the IDE.
 *
 * Hot path never hardlinks or junctions. Inputs come from a valid ready-stamp
 * (+ optional borrow-manifest env overlay).
 *
 * Windows: never nest-spawn borrowed Electron from the Host Electron process —
 * that boots a zombie main with no code.lock. All kinds use Win32_Process.Create.
 * Other platforms keep the Electron-as-Node CLI helper.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isPackagedAppDir } from './app-dir.ts'
import { readBorrowManifest } from './borrow/manifest.ts'
import { EXE_NAME, extensionsDir, userDataDir } from './borrow/paths.ts'
import { runtimeSettingsPath } from './runtime-settings.ts'
import { isProcessAlive } from './process-control.ts'
import { ideLaunchEnv, loadScrubbedParentEnv } from './scrub-env.ts'
import { spawnWindowsIde } from './spawn-windows.ts'
import { trace } from '../../shared/trace.ts'

const CODE_LOCK = 'code.lock'
/** Bound wait for the IDE to write `code.lock` after cold spawn (contract, not soft-adopt). */
const CODE_LOCK_WAIT_MS = 15_000
const CODE_LOCK_POLL_MS = 50

let scrubbedParentEnvPromise

/**
 * Extra argv for diagnostics. `DSH_IDE_CDP` must be a positive port number.
 */
function debugLaunchArgs() {
	const args = []
	const logLevel = typeof process.env.DSH_IDE_LOG === 'string' ? process.env.DSH_IDE_LOG.trim() : ''
	if (logLevel) {
		args.push(`--log=${logLevel}`)
	}
	const raw = process.env.DSH_IDE_CDP
	if (raw !== undefined && raw !== '') {
		const n = Number(raw)
		if (!Number.isInteger(n) || n <= 0) {
			throw /* plain-error: local invariant message text preserved (H21) */ new Error(`DSH_IDE_CDP must be a positive port number, got ${JSON.stringify(raw)}`)
		}
		args.push(`--remote-debugging-port=${n}`)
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

export function resolveLiveIdePid(userDataDir, trackedPid = null) {
	if (typeof trackedPid === 'number' && trackedPid > 0 && isProcessAlive(trackedPid)) {
		return trackedPid
	}
	return readCodeLockPid(userDataDir)
}

/**
 * Wait until `code.lock` names a live primary PID. Never adopts the helper spawn pid.
 * @param {string} dataDir
 * @param {{ timeoutMs?: number, pollMs?: number }} [options]
 * @returns {Promise<number | null>}
 */
export async function waitForCodeLockPid(dataDir: string, options: { timeoutMs?: number, pollMs?: number } = {}) {
	const timeoutMs = options.timeoutMs ?? CODE_LOCK_WAIT_MS
	const pollMs = options.pollMs ?? CODE_LOCK_POLL_MS
	const deadline = Date.now() + timeoutMs
	for (;;) {
		const pid = readCodeLockPid(dataDir)
		if (pid) return pid
		if (Date.now() >= deadline) return null
		await new Promise((resolvePromise) => setTimeout(resolvePromise, pollMs))
	}
}

function spawnDetached(exe: string, args: string[], { cwd, env, windowsHide = false }: any): Promise<{ pid: number, earlyExit: boolean }> {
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
			child.unref()
			outcome()
		}
		child.on('error', (error) => {
			settle(() => reject(error))
		})
		child.on('exit', (code, signalName) => {
			if (code === 0) {
				settle(() => resolvePromise({ pid: child.pid, earlyExit: true }))
			} else {
				settle(() => reject(/* plain-error: local invariant message text preserved (H21) */ new Error(`launcher exited with code ${String(code)}, signal ${String(signalName)}`)))
			}
		})
		child.on('spawn', () => {
			setImmediate(() => {
				if (!settled) {
					settle(() => resolvePromise({ pid: child.pid, earlyExit: false }))
				}
			})
		})
	})
}

/** AO-17 P2: optional LSH settings (lshIdleMinutes / lshMaxServers) as IDE-main env; invalid values are omitted (IDE falls back to its defaults). */
export function lshLaunchEnv(lsh?: { idleMs?: number; maxServers?: number; startupTimeoutMs?: number; watchdogMs?: number; diagnosticQuietMs?: number; diagnosticMaxMs?: number; languages?: string }): Record<string, string> {
	const out: Record<string, string> = {}
	if (typeof lsh?.idleMs === 'number' && Number.isFinite(lsh.idleMs) && lsh.idleMs > 0) out.DSH_IDE_LSH_IDLE_MS = String(Math.floor(lsh.idleMs))
	if (typeof lsh?.maxServers === 'number' && Number.isFinite(lsh.maxServers) && lsh.maxServers > 0) out.DSH_IDE_LSH_MAX_SERVERS = String(Math.floor(lsh.maxServers))
	if (typeof lsh?.startupTimeoutMs === 'number' && Number.isFinite(lsh.startupTimeoutMs) && lsh.startupTimeoutMs > 0) out.DSH_IDE_LSH_STARTUP_TIMEOUT_MS = String(Math.floor(lsh.startupTimeoutMs))
	// AO-17 P2 batch 29: configurable LSP table (JSON text) → IDE main env; empty text omitted (built-in table only).
	if (typeof lsh?.watchdogMs === 'number' && Number.isFinite(lsh.watchdogMs) && lsh.watchdogMs > 0) out.DSH_IDE_LSH_WATCHDOG_MS = String(Math.floor(lsh.watchdogMs))
	// AO-17 P2 batch 36: diagnostics budget (plan 33 §6 lsh.diagnosticQuietMs / lsh.diagnosticMaxMs).
	if (typeof lsh?.diagnosticQuietMs === 'number' && Number.isFinite(lsh.diagnosticQuietMs) && lsh.diagnosticQuietMs > 0) out.DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS = String(Math.floor(lsh.diagnosticQuietMs))
	if (typeof lsh?.diagnosticMaxMs === 'number' && Number.isFinite(lsh.diagnosticMaxMs) && lsh.diagnosticMaxMs > 0) out.DSH_IDE_LSH_DIAGNOSTIC_MAX_MS = String(Math.floor(lsh.diagnosticMaxMs))
	if (typeof lsh?.languages === 'string' && lsh.languages.trim() !== '') out.DSH_IDE_LSH_LANGUAGES = lsh.languages.trim()
	return out
}

async function buildLaunchEnv(parentPid: number, borrowEnv: Record<string, string>, appDir: string, editorCredential?: string): Promise<Record<string, any>> {
	scrubbedParentEnvPromise ??= loadScrubbedParentEnv()
	const scrubbedParentEnv = await scrubbedParentEnvPromise
	return ideLaunchEnv(scrubbedParentEnv, parentPid, borrowEnv, {
		packaged: !!(appDir && isPackagedAppDir(appDir)),
		editorCredential,
	})
}

/**
 * Start the IDE process. Windows always Create's the GUI binary (no nested Electron).
 * @param {string} exe
 * @param {string} cliJs
 * @param {string[]} sharedArgs
 * @param {string} runtimeDir
 * @param {Record<string, string>} env
 * @param {string} kind
 */
async function startIdeProcess(exe: string, cliJs: string, sharedArgs: string[], runtimeDir: string, env: Record<string, any>, kind: string): Promise<{ pid: number, earlyExit: boolean }> {
	if (process.platform === 'win32') {
		delete env.ELECTRON_RUN_AS_NODE
		trace(`launchWindowsGui kind=${kind} args=${JSON.stringify(sharedArgs)}`)
		const created = spawnWindowsIde(exe, sharedArgs, { cwd: runtimeDir, env })
		return { pid: created.pid, earlyExit: false }
	}

	const args = [cliJs, ...sharedArgs]
	env.ELECTRON_RUN_AS_NODE = '1'
	trace(`launchCli kind=${kind} args=${JSON.stringify(args)}`)
	return spawnDetached(exe, args, {
		cwd: runtimeDir,
		env,
		windowsHide: true,
	})
}

/**
 * @param {{
 *   stamp: {
 *     appDir: string,
 *     runtimeDir: string,
 *     cliJs: string,
 *     dshRoot: string,
 *     electronVersion: string,
 *   },
 *   extraArgs?: string[],
 *   existingIdePid?: number | null,
 *   parentPid?: number,
 *   kind: 'focus' | 'open-folder' | 'cold',
 *   editorCredential?: string,
 *   locale?: string,
 *   lsh?: { idleMs?: number; maxServers?: number; startupTimeoutMs?: number; languages?: string },
 *   background?: { idleMs?: number; autoOpenWindow?: boolean },
 *   trackIde?: (pid: number | null) => void,
 * }} options
 */
export async function launch({
	stamp,
	extraArgs = [],
	existingIdePid = null,
	parentPid = process.pid,
	kind,
	editorCredential,
	locale,
	lsh,
	background,
	trackIde,
}) {
	if (!trackIde || typeof trackIde !== 'function') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error('launch requires a lifecycle instance')
	}
	if (kind !== 'focus' && kind !== 'open-folder' && kind !== 'cold') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`launch requires kind focus|open-folder|cold, got ${JSON.stringify(kind)}`)
	}
	if (!stamp || typeof stamp.appDir !== 'string' || typeof stamp.runtimeDir !== 'string') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error('launch requires a valid ready stamp (installPrepare first)')
	}
	const parent = Number(parentPid)
	if (!Number.isInteger(parent) || parent <= 0) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`launch requires a live parent pid, got ${JSON.stringify(parentPid)}`)
	}

	const appDir = stamp.appDir
	const runtimeDir = stamp.runtimeDir
	const cliJs = stamp.cliJs ?? join(appDir, 'out', 'cli.js')
	const dataDir = userDataDir()
	const extDir = extensionsDir()
	const livePid = resolveLiveIdePid(dataDir, existingIdePid)

	if (existingIdePid && !livePid) {
		trackIde(null)
	}

	if ((kind === 'focus' || kind === 'open-folder') && !livePid) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`launch kind=${kind} requires a live IDE (code.lock / tracked pid); re-decide as cold`)
	}

	if (!existsSync(cliJs)) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`IDE cli.js missing at ${cliJs}; runtime requires installPrepare (no GUI handoff)`)
	}
	const exe = join(runtimeDir, EXE_NAME)
	if (!existsSync(exe)) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`borrowed Electron missing at ${exe}; reload plugin to repair`)
	}

	const manifest = readBorrowManifest()
	const borrowEnv = manifest?.envOverlay && typeof manifest.envOverlay === 'object'
		? manifest.envOverlay
		: {}

	const sharedArgs = [
		`--user-data-dir=${resolve(dataDir)}`,
		`--extensions-dir=${resolve(extDir)}`,
		`--dsh-parent-pid=${parent}`,
		'--disable-workspace-trust',
		...(typeof locale === 'string' && locale.trim() ? [`--locale=${locale.trim().toLowerCase()}`] : []),
		// Belt-and-suspenders: scanner already drops unbuilt mains under VSCODE_DEV
		// (extensionsScannerService.validateDevModeEntryPoints). CLI disable still
		// helps cold starts that reuse an older out/ without that filter.
		'--disable-extension=vscode.vscode-colorize-tests',
		'--disable-extension=vscode.vscode-colorize-perf-tests',
		'--disable-extension=vscode.terminal-suggest',
		'--disable-extension=vscode.vscode-api-tests',
		'--disable-extension=vscode.vscode-test-resolver',
		...debugLaunchArgs(),
		...extraArgs,
	]
	const env = await buildLaunchEnv(parent, borrowEnv, appDir, editorCredential)
	Object.assign(env, lshLaunchEnv(lsh))
	// AO-17 P2 batch 31: the Host rewrites this document when `lsh.*` changes; IDE main polls it and applies in place (plan 33 §7.3).
	env.DSH_IDE_RUNTIME_SETTINGS = runtimeSettingsPath(dataDir)
	// AO-17 P1 batch 17: windowless background core idle window → IDE main env (invalid/absent omitted; IDE default 30 min).
	if (typeof background?.idleMs === 'number' && Number.isFinite(background.idleMs) && background.idleMs > 0) env.DSH_IDE_BACKGROUND_IDLE_MS = String(Math.floor(background.idleMs))
	// AO-17 P1 batch 18: auto-open policy setting → IDE main env ('0' disables; absent means the default on).
	if (typeof background?.autoOpenWindow === 'boolean') env.DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW = background.autoOpenWindow ? '1' : '0'
	if (env.VSCODE_DEV !== '1' && env.VSCODE_DEV !== undefined) {
		trace(`launch warning: unexpected VSCODE_DEV=${JSON.stringify(env.VSCODE_DEV)}`)
	} else {
		trace(`launch env VSCODE_DEV=${env.VSCODE_DEV ?? '(omit packaged)'} DSH_PARENT_PID=${env.DSH_PARENT_PID}`)
	}

	const prepared = {
		borrow: {
			runtimeDir,
			envOverlay: borrowEnv,
			dshRoot: stamp.dshRoot,
			electronVersion: stamp.electronVersion,
		},
		userDataDir: dataDir,
		extensionsDir: extDir,
	}

	const started = await startIdeProcess(exe, cliJs, sharedArgs, runtimeDir, env, kind)

	if (kind === 'focus' || kind === 'open-folder') {
		const primary = resolveLiveIdePid(dataDir, livePid) ?? livePid
		trackIde(primary)
		trace(`launch ${kind} primary=${primary} helper=${started.pid} earlyExit=${started.earlyExit} args=${extraArgs.length}`)
		return {
			...prepared,
			...started,
			pid: primary,
			reused: true,
			kind,
		}
	}

	// Cold start: wait for the IDE's code.lock contract (live primary PID).
	// Do not treat the Create / helper pid as the product PID until lock agrees.
	const primary = await waitForCodeLockPid(dataDir)
	if (!primary) {
		trackIde(null)
		if (started.earlyExit) {
			throw /* plain-error: local invariant message text preserved (H21) */ new Error(`IDE launcher exited before writing code.lock (waited ${CODE_LOCK_WAIT_MS}ms)`)
		}
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`IDE process started but code.lock missing (waited ${CODE_LOCK_WAIT_MS}ms)`)
	}
	trackIde(primary)
	trace(`launch cold primary=${primary} spawn=${started.pid} earlyExit=${started.earlyExit}`)
	return {
		...prepared,
		...started,
		pid: primary,
		reused: !!started.earlyExit,
		kind: 'cold',
	}
}
