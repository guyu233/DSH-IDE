/**
 * W4.1 M1 — lifecycle kernel (rewritten from packages/host/src/kernel/lifecycle/controller.ts).
 *
 * Pure: only kernel modules + injected RuntimePort / Clock / TraceSink.
 * Every concrete runtime leaf (install/launch/state/appDir/process/sampler) is a port.
 */
import type { Clock, LifecycleCommands, LifecycleKernel, LifecycleLedger, LifecyclePhase, LifecycleQueries, LifecycleState, LifecycleStateView, ReportProcessBody, ReportProcessResult, RuntimePort, TraceSink } from '../ports.ts'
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
import { dshCrashLoopStep, dshCrashLoopReset, CRASH_WINDOW_MS } from '../capability/crashRecovery.ts'

/** IDE liveness poll: an editor closing mid-session feeds the `last` startup policy. */
const IDE_EXIT_POLL_MS = 2_000
/** Bound wait for an IDE process tree to exit before a locale restart. */
const LOCALE_RESTART_EXIT_WAIT_MS = 5_000

/** Same string as adapters/runtime/ready-stamp.ts INSTALL_INCOMPLETE (error text preserved). */
const INSTALL_INCOMPLETE = 'dsh-ide install incomplete; reload plugin to repair (or compile out/ + ensure Desktop)'

/**
 * @param {{ pluginRoot: string, appDir?: string }} options
 */
export function createLifecycleKernel(deps: { runtime: RuntimePort; clock: Clock; trace: TraceSink }): LifecycleKernel {
	const { runtime, clock, trace } = deps
	const lifecycle = createProcessOwnership({ control: runtime.process, trace })
	const authority = createConfigAuthority({ state: runtime.state, appDir: runtime.appDir })

	let state: LifecycleState = {
		phase: 'idle',
		at: null,
		reason: null,
		error: null,
		runtime: null,
		userDataDir: null,
	}

	/**
	 * H25=A — explicit phase state machine: the allowed-transition table and a
	 * forward-only guard (除了进入 disposed 终态外禁止回退/非法迁移). An illegal
	 * transition is refused explicitly and recorded to trace (never applied).
	 */
	const LIFECYCLE_TRANSITIONS: Readonly<Record<LifecyclePhase, readonly LifecyclePhase[]>> = {
		idle: ['installing', 'failed', 'closing'],
		installing: ['ready', 'install-failed', 'closing'],
		'install-failed': ['installing', 'closing'],
		ready: ['installing', 'launched', 'running', 'failed', 'closing'],
		launched: ['running', 'stopped', 'closing', 'failed'],
		running: ['stopped', 'closing', 'failed'],
		stopped: ['installing', 'closing'],
		failed: ['installing', 'closing'],
		closing: ['disposed'],
		disposed: [],
	}

	function canTransition(from: LifecyclePhase, to: LifecyclePhase): boolean {
		return LIFECYCLE_TRANSITIONS[from]?.includes(to) === true
	}

	function transitionPhase(next: LifecyclePhase): boolean {
		if (state.phase === next) return true
		if (!canTransition(state.phase, next)) {
			trace(`lifecycle phase transition rejected: ${state.phase} -> ${next}`)
			return false
		}
		state = { ...state, phase: next }
		return true
	}

	let disposed = false
	let installInFlight = null
	/** Aborted by teardown so an in-flight install cannot write a ready stamp. */
	const installAbort = new AbortController()
	/** True once the editor surface closed, so teardown cannot overwrite the fact. */
	let ideSurfaceClosed = false
	/** @type {NodeJS.Timeout | null} */
	let ideExitWatch = null
	/** AO-17 P1: an explicit quit / locale restart was signalled — the next IDE exit is expected, not a crash. */
	let expectedExit = false
	/** AO-17 P1: crash-loop state (shared with the exit watcher); a pending backoff deadline is `recoverAt`. */
	let crashLoop: { crashes: number; lastCrashAt: number } = { crashes: 0, lastCrashAt: 0 }
	let recoverAt = 0
	let recovering = false
	/** AO-17 P1 batch 13: clock time the current IDE process was launched (0 = none); the crash count clears only after it stays alive for CRASH_WINDOW_MS. */
	let crashSince = 0
	/** AO-17 P1 batch 13: when the expected-exit flag was set; a flag older than CRASH_WINDOW_MS while the process still runs is stale. */
	let expectedExitAt = 0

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
	/**
	 * AO-17 P1 batch 13: a crash-recovery relaunch that failed (spawn error, ready-stamp gate, …)
	 * must not silently end recovery with pid=null. Count it against the crash loop and re-arm
	 * the backoff deadline, or stop the watcher once the loop limit is reached.
	 */
	function recoveryFailed(errorText: string) {
		trace('ide crash recovery: restart failed: ' + errorText)
		if (disposed || ideExitWatch === null) return
		const again = dshCrashLoopStep(crashLoop, clock.now())
		crashLoop = again.state
		if (again.restart) {
			recoverAt = clock.now() + again.delayMs
			trace(`ide crash recovery: retry in ${again.delayMs}ms after failed start (consecutive=${crashLoop.crashes})`)
			return
		}
		expectedExit = false
		expectedExitAt = 0
		trace(`ide crash recovery: giving up after failed start (consecutive=${crashLoop.crashes})`)
		noteCrashRecoveryStopped()
	}

	/**
	 * AO-17 P1 batch 15: when recovery finally gives up (crash-loop ceiling reached, or repeated failed relaunch),
	 * record the Desktop surface as the last one in use so a `startupWindow: last` policy does not immediately
	 * try to reopen the IDE that keeps crashing.
	 */
	function noteCrashRecoveryStopped() {
		ideSurfaceClosed = true
		stopIdeExitWatch()
		const outcome = runtime.state.writeStartupState({ lastSurface: SURFACE_DESKTOP })
		trace(`ide crash recovery stopped; lastSurface=${outcome.lastSurface} ok=${outcome.ok}`)
	}

	function watchIdeExit() {
		if (ideExitWatch !== null) return
		const timer = setInterval(() => {
			if (disposed) return
			const pid = lifecycle.getIdePid()
			// AO-17 P1 crash recovery: a backoff deadline is pending and the old process is gone → retry start().
			if (recoverAt > 0 && clock.now() >= recoverAt) {
				// AO-17 P1 batch 15: an explicit quit that arrives during the backoff window cancels the pending restart.
				if (expectedExit) {
					recoverAt = 0
					expectedExit = false
					expectedExitAt = 0
					trace('ide crash recovery cancelled: expected exit noted during backoff')
					ideSurfaceClosed = true
					stopIdeExitWatch()
					const cancelled = runtime.state.writeStartupState({ lastSurface: SURFACE_DESKTOP })
					trace(`ide crash recovery cancelled; lastSurface=${cancelled.lastSurface} ok=${cancelled.ok}`)
					return
				}
				recoverAt = 0
				if (recovering) return
				recovering = true
				trace(`ide crash recovery: retry start after backoff (crashes=${crashLoop.crashes})`)
				void start('crash-recovery', { restoreWindows: 'all' }).then((outcome) => {
					recovering = false
					// Batch 13: a spawned process is not yet a recovered one — the crash count survives until it stays alive (alive branch below) or dshCrashLoopStep's quiet window.
					if (outcome.ok) { crashSince = clock.now(); trace('ide crash recovery: restarted pid=' + String(outcome.pid ?? 'null')) }
					else recoveryFailed(String(outcome.error ?? 'unknown'))
				}, (error) => { recovering = false; recoveryFailed(String(error)) })
				return
			}
			if (typeof pid !== 'number' || pid <= 0) return
			if (recoverAt > 0) return // waiting for the backoff deadline
			if (runtime.process.isAlive(pid)) { // still alive: a newer process may belong to a successful restart
				// Batch 13: only a process that stayed alive for the quiet window clears the crash loop.
				if (crashLoop.crashes > 0 && crashSince > 0 && clock.now() - crashSince >= CRASH_WINDOW_MS) { crashLoop = dshCrashLoopReset(); crashSince = 0 }
				// A stale expected-exit note (cancelled quit) must not mask a later real crash.
				if (expectedExit && expectedExitAt > 0 && clock.now() - expectedExitAt >= CRASH_WINDOW_MS) { expectedExit = false; expectedExitAt = 0; const restored = runtime.state.writeStartupState({ lastSurface: SURFACE_IDE }); trace(`ide expected exit flag expired (process still alive); lastSurface=${restored.lastSurface} ok=${restored.ok}`) }
				return
			}
			if (!expectedExit && !ideSurfaceClosed) {
				// Unexpected exit → crash. Step the crash loop; if a restart is allowed, re-arm the watch and record the deadline.
				const step = dshCrashLoopStep(crashLoop, clock.now())
				crashLoop = step.state
				crashSince = 0
				lifecycle.trackIde(null)
				if (step.restart) {
					recoverAt = clock.now() + step.delayMs
					trace(`ide crashed (pid=${pid}); restart in ${step.delayMs}ms (consecutive=${crashLoop.crashes})`)
					return
				}
				trace(`ide crashed (pid=${pid}); crash loop limit reached (${crashLoop.crashes}) — no restart`)
				expectedExit = false
				expectedExitAt = 0
				noteCrashRecoveryStopped()
				return
			}
			expectedExit = false
			expectedExitAt = 0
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

	function mark(phase: LifecyclePhase, reason: string | null, extra: Partial<LifecycleState> = {}): LifecycleState {
		if (state.phase !== phase && !canTransition(state.phase, phase)) {
			trace(`lifecycle phase transition rejected: ${state.phase} -> ${phase}`)
			// 只进不退：disposed 终态不可回退 — the response still carries the reason/error
			// but the stored phase stays at the terminal state.
			return { ...state, reason, ...extra }
		}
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
	function reportProcess(body: ReportProcessBody): ReportProcessResult {
		if (body === null || typeof body !== 'object') return { ok: false, error: 'process report is an object' }
		const op = (body as { op?: unknown }).op
		const pid = Number((body as { pid?: unknown }).pid)
		if (!Number.isInteger(pid) || pid <= 0) return { ok: false, error: 'pid must be a positive integer' }
		if (op === 'exit') {
			const marked = lifecycle.noteProcessExit(pid)
			return { ok: true, op: 'exit', pid, marked, live: lifecycle.snapshotProcesses().live }
		}
		if (op !== 'register') return { ok: false, error: `unknown process report op: ${String(op)}` }
		const b = body as { kind?: unknown; label?: unknown; parentPid?: unknown }
		const record = lifecycle.registerProcess({
			kind: typeof b.kind === 'string' && b.kind ? b.kind : 'ide-subprocess',
			pid,
			label: typeof b.label === 'string' ? b.label : '',
			parentPid: Number.isInteger(b.parentPid) ? b.parentPid as number : null,
			source: 'ide-main',
		})
		return { ok: true, op: 'register', id: record.id, live: lifecycle.snapshotProcesses().live }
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
		transitionPhase('closing')
		installAbort.abort()
		trace(`teardown reason=${reason} refuse=1`)
		// Cursor's "Last Used Windows": resume from the surface the user was in
		// when Harness exited. An editor still open at quit comes back; an editor
		// closed earlier in the session leaves the Harness window.
		const liveIde = lifecycle.getIdePid()
		// AO-17 P2 batch 28: an expected-exit note already persisted `lastSurface: desktop`; a Host unload inside the
		// watcher window must not overwrite it with 'ide' just because the pid is still tracked.
		const expectedPending = expectedExit && expectedExitAt > 0 && clock.now() - expectedExitAt < CRASH_WINDOW_MS
		const ideOpenAtExit = typeof liveIde === 'number' && liveIde > 0 && !ideSurfaceClosed && !expectedPending
		const surface = ideOpenAtExit ? SURFACE_IDE : SURFACE_DESKTOP
		const recorded = runtime.state.writeStartupState({ lastSurface: surface })
		trace(`teardown lastSurface=${surface} ideOpenAtExit=${ideOpenAtExit} ok=${recorded.ok}`)
		stopIdeExitWatch()
		// Keep borrow + ready-stamp for fast re-enable; Desktop drift invalidates stamp.
		// H25=A: phase enters closing (above) and only reaches the disposed terminal
		// state when the five-step ladder settles; no back-edge exists in the table.
		const running = shutdown.run(reason)
		void running.then(() => transitionPhase('disposed')).catch((error) => trace(`shutdown sequence failed: ${error}`))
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

	async function start(reason: string, startOptions: { path?: string, forceFocus?: boolean, openSettings?: boolean, restoreWindows?: string, editorCredential?: string, newWindow?: boolean, background?: boolean } = {}) {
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

		const nativeGateResult = runtime.native?.gate()
		if (nativeGateResult !== undefined && !nativeGateResult.ok) {
			trace(`start blocked: ${nativeGateResult.error}`)
			return {
				ok: false,
				...mark('failed', reason, { error: nativeGateResult.error ?? 'native-unavailable' }),
				pid: null,
			}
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
		// AO-17 P0 (plan 33 §5.4): multi-window launch — --new-window forces a second window
		// for the same folder (the window layer's forceNewWindow); background asks for no
		// focus steal (the editor opens the window without calling focus).
		const newWindow = startOptions.newWindow === true
		const background = startOptions.background === true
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
			if (!openSettings && !newWindow && isEnsureOnlyFocus({ live: !!existingIdePid, kind: decision.kind, forceFocus })) {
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
			if (newWindow) {
				extraArgs.push('--new-window')
			}
			if (background) {
				extraArgs.push('--dsh-background')
			}
			trace(`openIde decide reason=${reason} kind=${decision.kind} path=${decision.path ?? '(none)'} live=${!!existingIdePid} forceFocus=${forceFocus}`)
			const result = await runtime.launch.launch({
				stamp: ready.stamp,
				extraArgs,
				existingIdePid,
				kind: decision.kind as 'focus' | 'open-folder' | 'cold',
				trackIde: (pid) => lifecycle.trackIde(pid),
				editorCredential: typeof startOptions.editorCredential === 'string'
					? startOptions.editorCredential
					: undefined,
			})
			// H22 step 1: Job Object attach + C initial process-tree observation (trace / resource ledger source).
			if (typeof runtime.process.attachJob === 'function') {
				const attached = runtime.process.attachJob(result.pid)
				trace(`native job attach pid=${result.pid} ok=${attached}`)
			}
			if (typeof runtime.process.observeTree === 'function') {
				void runtime.process.observeTree(result.pid).then((rows) => {
					trace(`native process tree pid=${result.pid} count=${rows.length} rows=${rows.map((row) => `${row.pid}:${row.name}:${row.memory ?? 0}`).join(',')}`)
				}).catch(() => {})
			}
			if (disposed) {
				lifecycle.killIdeTree(result.pid, 'plugin-unload-race')
				return { ok: false, ...mark('failed', reason, { error: 'plugin is unloading' }), pid: null }
			}
			trace(`${result.reused ? 'reused' : 'launched'} kind=${result.kind ?? decision.kind} pid=${result.pid} path=${path ?? '(none)'} runtime=${result.borrow?.runtimeDir ?? 'n/a'}`)
			ideSurfaceClosed = false
			expectedExit = false
			expectedExitAt = 0
			crashSince = clock.now()
			// AO-17 P1 batch 13: a crash-recovery relaunch does NOT reset the crash loop here — only staying alive for CRASH_WINDOW_MS does.
			if (reason !== 'crash-recovery') {
				recoverAt = 0
				crashLoop = dshCrashLoopReset()
			}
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
	 * AO-16: cold restart with all windows restored after a language switch.
	 * Kills the existing IDE process tree and waits (bounded) for exit before
	 * calling start() again, so --locale reaches a fresh main process.
	 */
	async function restartForLocale(reason: string) {
		if (disposed) {
			trace('restartForLocale skipped: disposed')
			return { ok: false, ...mark('failed', reason, { error: 'plugin is unloading' }), pid: null }
		}
		const pid = lifecycle.getIdePid()
		if (typeof pid !== 'number' || pid <= 0 || !runtime.process.isAlive(pid)) {
			trace('restartForLocale skipped: no live IDE')
			return { ok: false, ...mark('running', reason, { error: null }), pid: null }
		}
		expectedExit = true
		expectedExitAt = clock.now()
		trace(`restartForLocale kill pid=${pid} reason=${reason}`)
		lifecycle.killIdeTree(pid, reason)
		const exited = await runtime.process.waitForExit(pid)
		trace(`restartForLocale exit pid=${pid} exited=${exited} alive=${runtime.process.isAlive(pid)}`)
		if (runtime.process.isAlive(pid)) {
			trace(`restartForLocale residual pid=${pid} force kill`)
			runtime.process.forceKillTree(pid, reason + '-residual')
			await runtime.process.waitForExit(pid)
		}
		ideSurfaceClosed = false
		const outcome = await start(reason, { restoreWindows: 'all' })
		trace(`restartForLocale start ok=${outcome.ok} pid=${outcome.pid ?? 'null'}`)
		return outcome
	}

	/**
	 * The editor reported its surface gone (last window closed) — macOS keeps the
	 * app alive after its windows, so process exit cannot carry this fact. The
	 * surface that remains in use is the Harness window (Cursor's model), so that
	 * is what `startupWindow: last` resumes from. Idempotent with the exit watcher.
	 */
	/** AO-17 P1: the current IDE exit is intentional (explicit quit / locale restart) — do not treat it as a crash. */
	function noteExpectedExit() {
		expectedExit = true
		expectedExitAt = clock.now()
		// AO-17 P2 batch 28: persist the explicit-quit fact right away (mirrors noteCrashRecoveryStopped). Before, only
		// the in-memory flag was set and `lastSurface: desktop` waited for the next watcher tick (up to IDE_EXIT_POLL_MS)
		// or teardown — a Host restart/reload in that window left `lastSurface: ide` on disk, so `startupWindow: last`
		// relaunched the IDE the user had just explicitly quit.
		const outcome = runtime.state.writeStartupState({ lastSurface: SURFACE_DESKTOP })
		trace(`ide expected exit noted; lastSurface=${outcome.lastSurface} ok=${outcome.ok}`)
	}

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
		noteExpectedExit,
		setStartup,
		start,
		restartForLocale,
		teardown,
		onPeerReady,
		installHostExitHooks: lifecycle.installHostExitHooks,
		snapshotProcesses: () => lifecycle.snapshotProcesses(),
	}
}
