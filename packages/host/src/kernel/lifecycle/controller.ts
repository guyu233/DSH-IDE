/**
 * W4.1 M1 — lifecycle kernel (rewritten from packages/host/src/kernel/lifecycle/controller.ts).
 *
 * Pure: only kernel modules + injected RuntimePort / Clock / TraceSink.
 * Every concrete runtime leaf (install/launch/state/appDir/process/sampler) is a port.
 */
import type { Clock, LifecycleKernel, RuntimePort, TraceSink } from '../ports.ts'
import { createShutdownSequence, raceWithDeadline } from './shutdown-sequence.ts'
import { decideOpenIde, isEnsureOnlyFocus } from './open-ide.ts'
import { createProcessOwnership } from '../process/ownership.ts'
import { diffProcessLedger } from '../process/ledger.ts'
import {
	DEFAULT_STARTUP_TARGET,
	SURFACE_DESKTOP,
	SURFACE_IDE,
	normalizeStartupTarget,
	resolveStartupLaunch,
	restoreModeForStartupTarget,
} from '../config/startup-policy.ts'
import { createConfigAuthority } from '../config/authority.ts'

/** IDE liveness poll: an editor closing mid-session feeds the `last` startup policy. */
const IDE_EXIT_POLL_MS = 2_000

/** Same string as adapters/runtime/ready-stamp.ts INSTALL_INCOMPLETE (error text preserved). */
const INSTALL_INCOMPLETE = 'dsh-ide install incomplete; reload plugin to repair (or compile out/ + ensure Desktop)'

/**
 * @param {{ pluginRoot: string, appDir?: string }} options
 */
export function createLifecycleKernel(deps: { runtime: RuntimePort; clock: Clock; trace: TraceSink }): LifecycleKernel {
	const { runtime, clock, trace } = deps
	const lifecycle = createProcessOwnership({ control: runtime.process, trace })
	const authority = createConfigAuthority({ state: runtime.state, appDir: runtime.appDir, pluginRoot: '', configured: undefined })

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
	 * W2 Q21: the five-step shutdown ladder. `refuse` is the `disposed` gate
	 * (start() answers structured 正在关闭), then drain → flush → dispose →
	 * kill with one shared 10s budget. `shutdown.snapshot()` is the
	 * observability surface for probes and the trace log.
	 */
	const shutdown = createShutdownSequence({
		drain: async (deadlineAt) => {
			if (installInFlight) await raceWithDeadline(Promise.resolve(installInFlight), deadlineAt)
		},
		flush: () => {
			// Host-side flush: the trace log is written synchronously already.
			trace(`shutdown flush: snapshot stage=${shutdown.snapshot().stages.map((row) => row.stage).join(',')}`)
		},
		dispose: async (deadlineAt) => {
			await lifecycle.disposeProcesses(deadlineAt)
		},
		kill: () => {
			lifecycle.killRemaining('shutdown-kill-step')
		},
		trace,
	})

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
			if (runtime.process.isAlive(pid)) return
			stopIdeExitWatch()
			lifecycle.trackIde(null)
			ideSurfaceClosed = true
			const outcome = runtime.state.writeStartupState({ lastSurface: SURFACE_DESKTOP })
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
			at: new Date(clock.now()).toISOString(),
			reason,
			...extra,
		}
		return state
	}

	function currentAppDir() {
		return authority.getAppDir()
	}

	/**
	 * W2 D1 channel (IDE main → host fiber registry): the IDE main process
	 * reports the child processes it spawned over the existing EditorPeer
	 * control surface (`POST /dsh-ide/ide/process`, same credential/loopback).
	 * Host keeps the one authoritative table; `handle` is a pid-level
	 * terminate→waitForExit pair (graceful terminate, then kill step).
	 */
	function reportProcess(body) {
		if (body === null || typeof body !== 'object') return { ok: false, error: 'process report is an object' }
		const op = body.op
		const pid = Number(body.pid)
		if (!Number.isInteger(pid) || pid <= 0) return { ok: false, error: 'pid must be a positive integer' }
		if (op === 'exit') {
			const marked = lifecycle.noteProcessExit(pid)
			return { ok: true, op, pid, marked, live: lifecycle.snapshotProcesses().live }
		}
		if (op !== 'register') return { ok: false, error: `unknown process report op: ${String(op)}` }
		const record = lifecycle.registerProcess({
			kind: typeof body.kind === 'string' && body.kind ? body.kind : 'ide-subprocess',
			pid,
			label: typeof body.label === 'string' ? body.label : '',
			parentPid: Number.isInteger(body.parentPid) ? body.parentPid : null,
			source: 'ide-main',
		})
		return { ok: true, op, id: record.id, live: lifecycle.snapshotProcesses().live }
	}

	/**
	 * W2 Q21 ladder kick-off. The `disposed` flag set synchronously is the
	 * refuse gate: every later start()/install() answers a structured
	 * 正在关闭 (no queue). The rest (drain → flush → dispose → kill) runs in
	 * the shared 10s sequence — probe-visible via `getShutdown()`.
	 */
	function teardown(reason) {
		if (disposed) return shutdown.snapshot()
		disposed = true
		installAbort.abort()
		trace(`teardown reason=${reason} refuse=1`)
		// Cursor's "Last Used Windows": resume from the surface the user was in
		// when Harness exited. An editor still open at quit comes back; an editor
		// closed earlier in the session leaves the Harness window.
		const liveIde = lifecycle.getIdePid()
		const ideOpenAtExit = typeof liveIde === 'number' && liveIde > 0 && !ideSurfaceClosed
		const surface = ideOpenAtExit ? SURFACE_IDE : SURFACE_DESKTOP
		const recorded = runtime.state.writeStartupState({ lastSurface: surface })
		trace(`teardown lastSurface=${surface} ideOpenAtExit=${ideOpenAtExit} ok=${recorded.ok}`)
		stopIdeExitWatch()
		// Keep borrow + ready-stamp for fast re-enable; Desktop drift invalidates stamp.
		state = { ...state, phase: state.phase === 'launched' || state.phase === 'ready' || state.phase === 'running' ? 'stopped' : state.phase }
		const running = shutdown.run(reason)
		void running.catch((error) => trace(`shutdown sequence failed: ${error}`))
		return running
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
		const outcome = await runtime.install.installPrepare({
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
				userDataDir: runtime.state.userDataDir(),
			}),
		}
	}

	async function start(reason: any, startOptions: { path?: string, forceFocus?: boolean, openSettings?: boolean, restoreWindows?: string, editorCredential?: string } = {}) {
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

		const ready = runtime.install.assertReadyStamp()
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
			const existingIdePid = runtime.launch.resolveLiveIdePid(
				runtime.state.userDataDir(),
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
			const result = await runtime.launch.launch({
				stamp: ready.stamp,
				extraArgs,
				existingIdePid,
				kind: decision.kind as any,
				trackIde: (pid) => lifecycle.trackIde(pid),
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
		const ready = runtime.install.assertReadyStamp()
		if (!ready.ok) {
			trace(`auto launch skipped: ${ready.error ?? INSTALL_INCOMPLETE}`)
			return
		}
		const policy = authority.getStartup()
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
		const outcome = runtime.state.writeStartupState({ lastSurface: SURFACE_DESKTOP })
		trace(`ide surface closed; lastSurface=${outcome.lastSurface} ok=${outcome.ok}`)
		return outcome
	}

	/**
	 * Current startup policy as the settings panel and auto-launch both read it.
	 * @returns {{ target: string, defaultTarget: string, lastSurface: string | null, launchIde: boolean, source: string }}
	 */
	function getStartup() {
		return authority.getStartup()
	}

	/**
	 * Settings control writer. Only the three product targets are accepted.
	 * @param {unknown} value
	 */
	function setStartup(value) {
		return authority.setStartup(value)
	}

	return {
		get appDir() {
			return currentAppDir()
		},
		borrowManifestPath: () => runtime.state.borrowManifestPath(),
		getState: () => {
			const ready = runtime.install.assertReadyStamp()
			return {
				...state,
				pid: lifecycle.getIdePid(),
				appDir: ready.ok ? ready.stamp.appDir : currentAppDir(),
				installOk: ready.ok,
			}
		},
		getIdePid: () => lifecycle.getIdePid(),
		/** W3: true once the editor surface closed (window gone); gates bus surface-unavailable. */
		getIdeSurfaceClosed: () => ideSurfaceClosed,
		getShutdown: () => shutdown.snapshot(),
		/** W2.5 Q49③: manifest ↔ runtime registry reconciliation (observation only). */
		getResourceLedger: (shutdownDone = false) => diffProcessLedger(lifecycle.snapshotProcesses().entries, { shutdownDone }),
		/** W2.5 Q49③: async snapshot with on-demand RSS/handle samples (short-lived query). */
		snapshotResourceLedger: async () => await runtime.sampler.snapshot(lifecycle.snapshotProcesses().entries),
		reportProcess,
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
