/**
 * γ runtime launch: CLI-only. Install owns borrow; this module only spawns.
 *
 * Hot path never hardlinks or junctions. Inputs come from a valid ready-stamp
 * (+ optional borrow-manifest env overlay).
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isPackagedAppDir } from './app-dir.mjs'
import {
	EXE_NAME,
	extensionsDir,
	readBorrowManifest,
	userDataDir,
} from './borrow/index.mjs'
import { isProcessAlive, trackIde } from './lifecycle.mjs'
import { ideLaunchEnv, loadScrubbedParentEnv } from './scrub-env.mjs'
import { trace } from '../shared/trace.mjs'

const CODE_LOCK = 'code.lock'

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
			throw new Error(`DSH_IDE_CDP must be a positive port number, got ${JSON.stringify(raw)}`)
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

function spawnDetached(exe, args, { cwd, env, windowsHide = false }) {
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
				settle(() => reject(new Error(`launcher exited with code ${String(code)}, signal ${String(signalName)}`)))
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

async function buildLaunchEnv(parentPid, borrowEnv, appDir, editorCredential) {
	scrubbedParentEnvPromise ??= loadScrubbedParentEnv()
	const scrubbedParentEnv = await scrubbedParentEnvPromise
	return ideLaunchEnv(scrubbedParentEnv, parentPid, borrowEnv, {
		packaged: !!(appDir && isPackagedAppDir(appDir)),
		editorCredential,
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
 * }} options
 */
export async function launch({
	stamp,
	extraArgs = [],
	existingIdePid = null,
	parentPid = process.pid,
	kind,
	editorCredential,
}) {
	if (kind !== 'focus' && kind !== 'open-folder' && kind !== 'cold') {
		throw new Error(`launch requires kind focus|open-folder|cold, got ${JSON.stringify(kind)}`)
	}
	if (!stamp || typeof stamp.appDir !== 'string' || typeof stamp.runtimeDir !== 'string') {
		throw new Error('launch requires a valid ready stamp (installPrepare first)')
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
		throw new Error(`launch kind=${kind} requires a live IDE (code.lock / tracked pid); re-decide as cold`)
	}

	if (!existsSync(cliJs)) {
		throw new Error(`IDE cli.js missing at ${cliJs}; runtime requires installPrepare (no GUI handoff)`)
	}
	const exe = join(runtimeDir, EXE_NAME)
	if (!existsSync(exe)) {
		throw new Error(`borrowed Electron missing at ${exe}; reload plugin to repair`)
	}

	const manifest = readBorrowManifest()
	const borrowEnv = manifest?.envOverlay && typeof manifest.envOverlay === 'object'
		? manifest.envOverlay
		: {}

	const args = [
		cliJs,
		`--user-data-dir=${resolve(dataDir)}`,
		`--extensions-dir=${resolve(extDir)}`,
		`--dsh-parent-pid=${parentPid}`,
		'--disable-workspace-trust',
		...debugLaunchArgs(),
		...extraArgs,
	]
	const env = await buildLaunchEnv(parentPid, borrowEnv, appDir, editorCredential)
	env.ELECTRON_RUN_AS_NODE = '1'
	trace(`launchCli kind=${kind} args=${JSON.stringify(args)}`)

	const started = await spawnDetached(exe, args, {
		cwd: runtimeDir,
		env,
		windowsHide: true,
	})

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

	if (started.earlyExit) {
		const adopted = readCodeLockPid(dataDir)
		if (!adopted) {
			trackIde(null)
			throw new Error('IDE launcher exited before writing code.lock')
		}
		trackIde(adopted)
		trace(`launch cold earlyExit adopted primary=${adopted} helper=${started.pid}`)
		return {
			...prepared,
			...started,
			pid: adopted,
			reused: true,
			kind: 'cold',
		}
	}

	const primary = readCodeLockPid(dataDir)
	if (!primary) {
		trackIde(null)
		throw new Error('IDE process started but code.lock missing')
	}
	trackIde(primary)
	trace(`launch cold primary=${primary} spawn=${started.pid}`)
	return {
		...prepared,
		...started,
		pid: primary,
		reused: false,
		kind: 'cold',
	}
}
