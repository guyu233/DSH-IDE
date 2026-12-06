/**
 * L2 Launch controller (γ): install-time borrow + runtime CLI-only start.
 *
 * install/repair own materialize. start refuses without a valid ready stamp
 * and never hardlinks on the hot path. Concurrent start waits for installInFlight.
 */
import { resolveAppDir } from './app-dir.mjs'
import { borrowManifestPath, userDataDir } from './borrow/index.mjs'
import {
	INSTALL_INCOMPLETE,
	assertReadyStamp,
	installPrepare,
	repairPrepare,
} from './install-prepare.mjs'
import { launch, resolveLiveIdePid } from './launch.mjs'
import { getIdePid, installHostExitHooks, killIdeTree, trackIde } from './lifecycle.mjs'
import { decideOpenIde, isEnsureOnlyFocus } from './open-ide.mjs'
import { trace } from '../shared/trace.mjs'

/**
 * @param {{ pluginRoot: string, appDir?: string, autoLaunch?: boolean }} options
 */
export function createLaunchController(options) {
	const pluginRoot = options.pluginRoot
	const configuredAppDir = options.appDir
	const autoLaunch = options.autoLaunch === true

	let state = {
		phase: 'idle',
		at: null,
		reason: null,
		error: null,
		runtime: null,
		userDataDir: null,
	}

	let disposed = false
	let installInFlight = null

	function mark(phase, reason, extra = {}) {
		state = {
			...state,
			phase,
			at: new Date().toISOString(),
			reason,
			...extra,
		}
		return state
	}

	function currentAppDir() {
		return resolveAppDir({ configured: configuredAppDir, pluginRoot })
	}

	function teardown(reason) {
		if (disposed) return
		disposed = true
		trace(`teardown reason=${reason}`)
		killIdeTree(getIdePid(), reason)
		trackIde(null)
		// Keep borrow + ready-stamp for fast re-enable; Desktop drift invalidates stamp.
		state = { ...state, phase: state.phase === 'launched' || state.phase === 'ready' || state.phase === 'running' ? 'stopped' : state.phase }
	}

	async function install(reason = 'apply') {
		if (disposed) return { ok: false, ...mark('install-failed', reason, { error: 'plugin is unloading' }) }
		if (installInFlight) return installInFlight
		installInFlight = runInstall(reason).finally(() => {
			installInFlight = null
		})
		return installInFlight
	}

	async function runInstall(reason) {
		mark('installing', reason, { error: null })
		trace(`installPrepare start reason=${reason}`)
		const outcome = installPrepare({ pluginRoot, appDir: configuredAppDir })
		if (!outcome.ok) {
			trace(`installPrepare failed: ${outcome.error}`)
			return { ok: false, ...mark('install-failed', reason, { error: outcome.error }) }
		}
		trace(`installPrepare ok appDir=${outcome.stamp.appDir} electron=${outcome.stamp.electronVersion}`)
		return {
			ok: true,
			stamp: outcome.stamp,
			...mark('ready', reason, {
				error: null,
				runtime: outcome.stamp.runtimeDir,
				userDataDir: userDataDir(),
			}),
		}
	}

	async function repair(reason = 'repair') {
		if (disposed) return { ok: false, ...mark('install-failed', reason, { error: 'plugin is unloading' }) }
		if (installInFlight) return installInFlight
		installInFlight = runRepair(reason).finally(() => {
			installInFlight = null
		})
		return installInFlight
	}

	async function runRepair(reason) {
		mark('installing', reason, { error: null })
		trace(`repairPrepare start reason=${reason}`)
		const outcome = repairPrepare({ pluginRoot, appDir: configuredAppDir })
		if (!outcome.ok) {
			trace(`repairPrepare failed: ${outcome.error}`)
			return { ok: false, ...mark('install-failed', reason, { error: outcome.error }) }
		}
		trace(`repairPrepare ok appDir=${outcome.stamp.appDir}`)
		return {
			ok: true,
			stamp: outcome.stamp,
			...mark('ready', reason, {
				error: null,
				runtime: outcome.stamp.runtimeDir,
				userDataDir: userDataDir(),
			}),
		}
	}

	async function start(reason, startOptions = {}) {
		if (disposed) return { ok: false, ...mark('failed', reason, { error: 'plugin is unloading' }), pid: null }

		// Wait for in-flight install so apply→start does not race the stamp.
		if (installInFlight) {
			const installed = await installInFlight
			if (!installed?.ok) {
				return {
					ok: false,
					...mark('install-failed', reason, { error: installed?.error ?? INSTALL_INCOMPLETE }),
					pid: null,
				}
			}
		}

		const ready = assertReadyStamp()
		if (!ready.ok) {
			trace(`start blocked: ${ready.error}`)
			return {
				ok: false,
				...mark(state.phase === 'install-failed' ? 'install-failed' : 'failed', reason, { error: ready.error }),
				pid: null,
			}
		}

		const path = typeof startOptions.path === 'string' && startOptions.path.trim()
			? startOptions.path.trim()
			: undefined
		const forceFocus = startOptions.forceFocus === true

		try {
			const existingIdePid = resolveLiveIdePid(
				userDataDir(),
				getIdePid(),
			)
			const decision = decideOpenIde({
				live: !!existingIdePid,
				path,
			})
			if (isEnsureOnlyFocus({ live: !!existingIdePid, kind: decision.kind, forceFocus })) {
				trace(`start ensure-only reason=${reason} pid=${existingIdePid}`)
				return {
					ok: true,
					reused: true,
					kind: 'focus',
					path: path ?? null,
					...mark('running', reason, { error: null }),
					pid: existingIdePid,
				}
			}
			const extraArgs = decision.kind === 'open-folder' || decision.kind === 'cold'
				? (decision.path ? [decision.path] : [])
				: []
			trace(`openIde decide reason=${reason} kind=${decision.kind} path=${decision.path ?? '(none)'} live=${!!existingIdePid} forceFocus=${forceFocus}`)
			const result = await launch({
				stamp: ready.stamp,
				extraArgs,
				existingIdePid,
				kind: decision.kind,
				editorCredential: typeof startOptions.editorCredential === 'string'
					? startOptions.editorCredential
					: undefined,
			})
			trace(`${result.reused ? 'reused' : 'launched'} kind=${result.kind ?? decision.kind} pid=${result.pid} path=${path ?? '(none)'} runtime=${result.borrow?.runtimeDir ?? 'n/a'}`)
			const next = mark(result.reused ? 'running' : 'launched', reason, {
				runtime: result.borrow?.runtimeDir ?? state.runtime,
				userDataDir: result.userDataDir ?? state.userDataDir,
				error: null,
			})
			return {
				ok: true,
				reused: !!result.reused,
				kind: result.kind ?? decision.kind,
				path: path ?? null,
				...next,
				pid: result.pid,
			}
		} catch (error) {
			trace(`start failed: ${error}`)
			return { ok: false, ...mark('failed', reason, { error: String(error?.message ?? error) }), pid: null }
		}
	}

	function onPeerReady() {
		if (!autoLaunch || disposed) return
		const ready = assertReadyStamp()
		if (!ready.ok) {
			trace(`auto launch skipped: ${ready.error ?? INSTALL_INCOMPLETE}`)
			return
		}
		void start('auto').catch((error) => trace(`auto launch failed: ${error}`))
	}

	return {
		get appDir() {
			return currentAppDir()
		},
		autoLaunch,
		borrowManifestPath,
		getState: () => {
			const ready = assertReadyStamp()
			return {
				...state,
				pid: getIdePid(),
				appDir: ready.ok ? ready.stamp.appDir : currentAppDir(),
				installOk: ready.ok,
			}
		},
		getIdePid: () => getIdePid(),
		install,
		repair,
		start,
		teardown,
		onPeerReady,
		installHostExitHooks,
	}
}
