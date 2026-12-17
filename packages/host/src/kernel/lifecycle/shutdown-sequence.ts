/**
 * Q21 five-step shutdown ladder (W2 D2, three exit paths share one shape).
 *
 * The ladder is observable: every stage records its start/end on a
 * `ShutdownSnapshot` and emits one trace line with its budget. The total
 * budget is 10s; stages never exceed their own slice.
 *
 * Stage order: refuse → drain → flush → dispose → kill
 *   refuse   — stop accepting new starts; answer structured "正在关闭" (caller gate).
 *   drain    — 2–5s bounded grace for in-flight work; the caller's drain callback
 *              resolves early when nothing is in flight.
 *   flush    — write out transcripts / editor state / logs (best effort).
 *   dispose  — reverse-registration effect disposal: terminate() → waitForExit()
 *              for every registered process handle.
 *   kill     — force-kill whatever survived the graceful disposal.
 *
 * Crash path (host dies without Cordis): only flush + kill — that is the
 * DSH_PARENT_PID watchdog's job (dshParentLifecycle / bootstrap-fork), not this
 * ladder. A process `exit` hook may only call the synchronous flush+kill leaf.
 */

export const SHUTDOWN_TOTAL_MS = 10_000

export type ShutdownStageName = 'refuse' | 'drain' | 'flush' | 'dispose' | 'kill'

export interface ShutdownStage {
	stage: ShutdownStageName
	/** Milliseconds from ladder start when this stage began. */
	atMs: number
	/** Milliseconds from ladder start when this stage ended. */
	endMs: number
	budgetMs: number
	detail?: string
}

export interface ShutdownSnapshot {
	active: boolean
	done: boolean
	reason: string | null
	startedAt: number | null
	stages: ShutdownStage[]
	totalMs: number
}

export interface ShutdownSequenceDeps {
	/** bounded in-flight drain; resolve early when nothing is in flight. */
	drain?: (deadlineAt: number) => void | Promise<void>
	/** flush transcripts/attachments/editor state/logs (best effort). */
	flush?: (deadlineAt: number) => void | Promise<void>
	/** dispose step: terminate() → waitForExit() over the registry, reverse order. */
	dispose?: (deadlineAt: number) => void | Promise<void>
	/** kill step: force-kill the process tree that survived. */
	kill?: (deadlineAt: number) => void | Promise<void>
	now?: () => number
	trace?: (message: string) => void
	totalMs?: number
	drainMs?: number
	flushMs?: number
	disposeMs?: number
}

const DEFAULT_DRAIN_MS = 3_000
const DEFAULT_FLUSH_MS = 1_000
const DEFAULT_DISPOSE_MS = 4_000

export interface ShutdownSequence {
	run(reason: string): Promise<ShutdownSnapshot>
	snapshot(): ShutdownSnapshot
}

/** Await `promise` but stop waiting at `deadlineAt` (the deadline owns the promise). */
export function raceWithDeadline(promise: Promise<unknown>, deadlineAt: number): Promise<unknown> {
	let timer: ReturnType<typeof setTimeout> | undefined
	return Promise.race([
		promise.catch(() => undefined).finally(() => {
			if (timer !== undefined) clearTimeout(timer)
		}),
		new Promise((resolve) => {
			timer = setTimeout(resolve, Math.max(0, deadlineAt - Date.now()))
			timer.unref?.()
		}),
	])
}

export function createShutdownSequence(deps: ShutdownSequenceDeps = {}): ShutdownSequence {
	const now = deps.now ?? (() => Date.now())
	const totalMs = deps.totalMs ?? SHUTDOWN_TOTAL_MS
	const drainMs = deps.drainMs ?? DEFAULT_DRAIN_MS
	const flushMs = deps.flushMs ?? DEFAULT_FLUSH_MS
	const disposeMs = deps.disposeMs ?? DEFAULT_DISPOSE_MS
	const traceFn = deps.trace ?? (() => {})

	let snapshot: ShutdownSnapshot = { active: false, done: false, reason: null, startedAt: null, stages: [], totalMs: 0 }
	let running: Promise<ShutdownSnapshot> | null = null

	async function stage(name: ShutdownStageName, budgetMs: number, fn: (deadlineAt: number) => void | Promise<void>) {
		const atMs = now() - (snapshot.startedAt ?? now())
		const deadlineAt = (snapshot.startedAt ?? now()) + Math.min(totalMs, atMs + budgetMs)
		traceFn(`shutdown stage=${name} at=${atMs}ms budget=${budgetMs}ms reason=${snapshot.reason}`)
		try {
			await fn(deadlineAt)
		} catch (error) {
			traceFn(`shutdown stage=${name} error=${String((error as Error)?.message ?? error)}`)
		}
		const endMs = now() - (snapshot.startedAt ?? now())
		snapshot.stages.push({ stage: name, atMs, endMs, budgetMs })
	}

	async function run(reason: string): Promise<ShutdownSnapshot> {
		if (running) return running
		const startedAt = now()
		snapshot = { active: true, done: false, reason, startedAt, stages: [], totalMs: 0 }
		running = (async () => {
			// 1. refuse — the caller flipped its own gate before calling run(); record it here.
			await stage('refuse', 0, () => {})
			// 2. drain — bounded grace; deadline capped by this stage's slice.
			await stage('drain', drainMs, (deadlineAt) => deps.drain?.(deadlineAt))
			// 3. flush
			await stage('flush', flushMs, (deadlineAt) => deps.flush?.(deadlineAt))
			// 4. dispose — reverse registration order, terminate() → waitForExit()
			await stage('dispose', disposeMs, (deadlineAt) => deps.dispose?.(deadlineAt))
			// 5. kill — force-kill what is left; the slice ends at the total budget.
			const killAt = now() - startedAt
			await stage('kill', Math.max(0, totalMs - killAt), (deadlineAt) => deps.kill?.(deadlineAt))
			snapshot.done = true
			snapshot.active = false
			snapshot.totalMs = now() - startedAt
			traceFn(`shutdown done reason=${reason} total=${snapshot.totalMs}ms stages=${snapshot.stages.map((row) => `${row.stage}@${row.atMs}ms`).join('>')}`)
			return snapshot
		})()
		return running
	}

	return { run, snapshot: () => snapshot }
}
