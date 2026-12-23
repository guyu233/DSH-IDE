/**
 * AO-17 P1 (model B) — crash-recovery policy, pure (plan 33 §5.4/§11).
 *
 * Host-side building blocks only: an IDE crash marks the surface closed and schedules a demand-driven
 * restart with exponential backoff (1s, 2s, 4s … cap 30s) and a crash-loop ceiling. The Host controller
 * owns timers and launch; this module decides the delay and when the loop must stop.
 */

/** Cap for one crash backoff delay (ms). */
export const CRASH_BACKOFF_CAP_MS = 30_000
/** First crash delay (ms). */
export const CRASH_BACKOFF_BASE_MS = 1_000
/** Max consecutive crashes inside the window before restarting is refused. */
export const CRASH_LOOP_LIMIT = 5
/** A crash older than this resets the consecutive-crash counter (ms). */
export const CRASH_WINDOW_MS = 60_000

export interface DshCrashLoopState {
	/** Consecutive crashes since the last reset. */
	readonly crashes: number
	/** Timestamp (ms) of the last recorded crash, 0 when none. */
	readonly lastCrashAt: number
}

/** Delay before the next restart attempt after `attempt` consecutive crash(es): 1s→2s→4s… cap 30s. */
export function dshCrashBackoffMs(attempts: number): number {
	const n = Number.isFinite(attempts) ? Math.max(0, Math.floor(attempts)) : 0
	return Math.min(CRASH_BACKOFF_CAP_MS, CRASH_BACKOFF_BASE_MS * 2 ** Math.max(0, n - 1))
}

/**
 * Record one crash and decide whether a restart is still allowed.
 * A crash more than CRASH_WINDOW_MS after the previous one restarts the counter (fresh incident).
 * Once `crashes >= CRASH_LOOP_LIMIT` the loop stops: `restart: false`, delay is 0.
 */
export function dshCrashLoopStep(state: DshCrashLoopState, now: number): { state: DshCrashLoopState; restart: boolean; delayMs: number } {
	const freshIncident = state.lastCrashAt > 0 && now - state.lastCrashAt > CRASH_WINDOW_MS
	const crashes = (freshIncident ? 0 : state.crashes) + 1
	const next: DshCrashLoopState = { crashes, lastCrashAt: now }
	if (crashes >= CRASH_LOOP_LIMIT) return { state: next, restart: false, delayMs: 0 }
	return { state: next, restart: true, delayMs: dshCrashBackoffMs(crashes) }
}

/** A restart succeeded: clear the crash loop. */
export function dshCrashLoopReset(): DshCrashLoopState { return { crashes: 0, lastCrashAt: 0 } }
