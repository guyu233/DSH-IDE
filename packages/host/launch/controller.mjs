/**
 * L2 Launch controller (γ): install-time borrow + runtime CLI-only start.
 *
 * apply-time install owns materialize. start refuses without a valid ready stamp
 * and never hardlinks on the hot path. Concurrent start waits for installInFlight.
 */
import { resolveAppDir } from './app-dir.mjs'
import { borrowManifestPath, userDataDir } from './borrow/paths.mjs'
import { launch, resolveLiveIdePid } from './launch.mjs'
import { createLifecycle } from './lifecycle.mjs'
import { decideOpenIde, isEnsureOnlyFocus } from './open-ide.mjs'
import { INSTALL_INCOMPLETE, assertReadyStamp } from './ready-stamp.mjs'
import {
	DEFAULT_STARTUP_TARGET,
	SURFACE_DESKTOP,
	SURFACE_IDE,
	normalizeStartupTarget,
	readStartupState,
	recordLastSurface,
	resolveStartupLaunch,
	restoreModeForStartupTarget,
	setStartupTarget,
} from './startup-window.mjs'
import { trace } from '../shared/trace.mjs'

/** IDE liveness poll: an editor closing mid-session feeds the `last` startup policy. */
const IDE_EXIT_POLL_MS = 2_000

/**
 * @param {{ pluginRoot: string, appDir?: string }} options
 */
export function createLaunchController(options) {
	const pluginRoot = options.pluginRoot
	const configuredAppDir = options.appDir
	const lifecycle = createLifecycle()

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
	/** Aborted by teardown so an in-flight install cannot write a ready stamp. */
	const installAbort = new AbortController()
	/** True once the editor surface closed, so teardown cannot overwrite the fact. */
	let ideSurfaceClosed = false
	/** @type {NodeJS.Timeout | null} */
	let ideExitWatch = null

	/**
	 * The editor closing mid-session leaves the Harness window as the surface in
	 * use, so `startupWindow: last` resumes from the app next time (Cursor's
	 * "Last Used Windows"). Teardown records the surface again from live state;
	 * this watcher is what survives a Host crash.
	 */
	function watchIdeExit() {
		if (ideExitWatch !== null) return
		const timer = setInterval(() => {
			if (disposed) return
			const pid = lifecycle.getIdePid()
			if (typeof pid !== 'number' || pid <= 0) return
			let alive = true
			try {
				process.kill(pid, 0)
			} catch (error) {
				alive = error?.code !== 'ESRCH'
			}
			if (alive) return
			stopIdeExitWatch()
			lifecycle.trackIde(null)
			ideSurfaceClosed = true
			const outcome = recordLastSurface(SURFACE_DESKTOP)
			trace(`ide window closed (pid=${pid}); lastSurface=${outcome.lastSurface} ok=${outcome.ok}`)
		}, IDE_EXIT_POLL_MS)
		timer.unref?.()
		ideExitWatch = timer
	}

	function stopIdeExitWatch() {
		if (ideExitWatch === null) return
		clearInterval(ideExitWatch)
		ideExitWatch = null
	}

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
		installAbort.abort()
		trace(`teardown reason=${reason}`)
		// Cursor's "Last Used Windows": resume from the surface the user was in
		// when Harness exited. An editor still open at quit comes back; an editor
		// closed earlier in the session leaves the Harness window.
		const liveIde = lifecycle.getIdePid()
		const ideOpenAtExit = typeof liveIde === 'number' && liveIde > 0 && !ideSurfaceClosed
		const surface = ideOpenAtExit ? SURFACE_IDE : SURFACE_DESKTOP
		const recorded = recordLastSurface(surface)
		trace(`teardown lastSurface=${surface} ideOpenAtExit=${ideOpenAtExit} ok=${recorded.ok}`)
		stopIdeExitWatch()
		lifecycle.killIdeTree(lifecycle.getIdePid(), reason)
		lifecycle.trackIde(null)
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
		// Install-only module: loaded on demand so plugin apply does not parse
		// the borrow materialize machinery.
		const { installPrepare } = await import('./install-prepare.mjs')
		const outcome = await installPrepare({
			pluginRoot,
			appDir: configuredAppDir,
			signal: installAbort.signal,
		})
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
		// `installInFlight` can resolve after plugin unload began. Re-check before
		// touching the stamp or spawning: an unloading plugin must never start an
		// IDE that its already-run teardown will not reap.
		if (disposed) {
			return { ok: false, ...mark('failed', reason, { error: 'plugin is unloading' }), pid: null }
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
		const openSettings = startOptions.openSettings === true
		// Launcher intent for the editor's restore policy. The editor's window layer
		// decides (explicit user setting wins); this is not a window-launch switch.
		const restoreWindows = typeof startOptions.restoreWindows === 'string' && startOptions.restoreWindows.trim().length > 0
			? startOptions.restoreWindows.trim()
			: undefined

		try {
			const existingIdePid = resolveLiveIdePid(
				userDataDir(),
				lifecycle.getIdePid(),
			)
			const decision = decideOpenIde({
				live: !!existingIdePid,
				path,
			})
			// openSettings must reach the IDE even for an ensure-only focus, so it
			// cannot take the no-spawn shortcut.
			if (!openSettings && isEnsureOnlyFocus({ live: !!existingIdePid, kind: decision.kind, forceFocus })) {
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
			if (openSettings) {
				extraArgs.push('--dsh-open-settings')
			}
			if (restoreWindows) {
				extraArgs.push(`--dsh-restore-windows=${restoreWindows}`)
			}
			trace(`openIde decide reason=${reason} kind=${decision.kind} path=${decision.path ?? '(none)'} live=${!!existingIdePid} forceFocus=${forceFocus}`)
			const result = await launch({
				stamp: ready.stamp,
				extraArgs,
				existingIdePid,
				kind: decision.kind,
				lifecycle,
				editorCredential: typeof startOptions.editorCredential === 'string'
					? startOptions.editorCredential
					: undefined,
			})
			if (disposed) {
				lifecycle.killIdeTree(result.pid, 'plugin-unload-race')
				return { ok: false, ...mark('failed', reason, { error: 'plugin is unloading' }), pid: null }
			}
			trace(`${result.reused ? 'reused' : 'launched'} kind=${result.kind ?? decision.kind} pid=${result.pid} path=${path ?? '(none)'} runtime=${result.borrow?.runtimeDir ?? 'n/a'}`)
			ideSurfaceClosed = false
			watchIdeExit()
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
		if (disposed) return
		const ready = assertReadyStamp()
		if (!ready.ok) {
			trace(`auto launch skipped: ${ready.error ?? INSTALL_INCOMPLETE}`)
			return
		}
		const policy = startupPolicy()
		const restoreWindows = restoreModeForStartupTarget(policy.target)
		trace(`startup policy target=${policy.target} lastSurface=${policy.lastSurface ?? '(none)'} launchIde=${policy.launchIde} source=${policy.source} restore=${restoreWindows ?? '(stock)'}`)
		if (!policy.launchIde) return
		void start('auto', restoreWindows ? { restoreWindows } : {}).catch((error) => trace(`auto launch failed: ${error}`))
	}

	/**
	 * The editor reported its surface gone (last window closed) — macOS keeps the
	 * app alive after its windows, so process exit cannot carry this fact. The
	 * surface that remains in use is the Harness window (Cursor's model), so that
	 * is what `startupWindow: last` resumes from. Idempotent with the exit watcher.
	 */
	function noteIdeSurfaceClosed() {
		ideSurfaceClosed = true
		const outcome = recordLastSurface(SURFACE_DESKTOP)
		trace(`ide surface closed; lastSurface=${outcome.lastSurface} ok=${outcome.ok}`)
		return outcome
	}

	/**
	 * Current startup policy as the settings panel and auto-launch both read it.
	 * @returns {{ target: string, defaultTarget: string, lastSurface: string | null, launchIde: boolean, source: string }}
	 */
	function getStartup() {
		const stored = readStartupState()
		const policy = resolveStartupLaunch({ ...stored })
		return {
			target: policy.target,
			defaultTarget: DEFAULT_STARTUP_TARGET,
			lastSurface: policy.lastSurface,
			launchIde: policy.launchIde,
			source: policy.source,
		}
	}

	function startupPolicy() {
		return resolveStartupLaunch({ ...readStartupState() })
	}

	/**
	 * Settings control writer. Only the three product targets are accepted.
	 * @param {unknown} value
	 */
	function setStartup(value) {
		const target = normalizeStartupTarget(value)
		if (!target) {
			return { ok: false, code: 'bad-request', error: `unknown startup target: ${String(value)}` }
		}
		const outcome = setStartupTarget(target)
		if (!outcome.ok) return { ok: false, code: outcome.code ?? 'write-failed', error: outcome.error }
		return { ok: true, ...getStartup() }
	}

	return {
		get appDir() {
			return currentAppDir()
		},
		borrowManifestPath,
		getState: () => {
			const ready = assertReadyStamp()
			return {
				...state,
				pid: lifecycle.getIdePid(),
				appDir: ready.ok ? ready.stamp.appDir : currentAppDir(),
				installOk: ready.ok,
			}
		},
		getIdePid: () => lifecycle.getIdePid(),
		getStartup,
		install,
		noteIdeSurfaceClosed,
		setStartup,
		start,
		teardown,
		onPeerReady,
		installHostExitHooks: lifecycle.installHostExitHooks,
		lifecycle,
	}
}
