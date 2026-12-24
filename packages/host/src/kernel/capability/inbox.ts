/**
 * Reverse capability inbox: Host tools enqueue work; the IDE long-polls and
 * posts results. Credentials stay in the main process / Peer layer — this
 * module only queues JSON (ask / take / complete).
 *
 * H19=B state machine — jobs Map is the single source of truth:
 *   jobs: Map<id, Job>   one Job per ask, exactly one of three states
 *   queued → taken → settled
 *   queue: string[]      ids of jobs that are still queued (ask order)
 *   pollers: []          waiting IDE long-poll takers
 *
 * There is no per-job no-taker timer: a queued job carries
 * noTakerDeadline = enqueuedAt + noTakerGraceMs and ONE queue-level scan
 * timer walks only ids still in queue. A taken job is no longer in queue, so
 * the scan structurally cannot kill it (the P0 bug).
 */
import { randomUUID } from 'node:crypto'
import { DshIdeError } from '../errors.ts'

const DEFAULT_ASK_TIMEOUT_MS = 30_000
const DEFAULT_POLL_TIMEOUT_MS = 25_000
/** An open IDE long-polls continuously; this grace covers a peer that is just starting. */
const DEFAULT_NO_TAKER_GRACE_MS = 2_000
/**
 * Presence grace: a long-poll ends every 25 s and the IDE re-arms immediately,
 * so the poller count alone is not a stable "IDE is here" signal. Keep presence
 * true across that re-arm gap, and across the startup gap before the first poll.
 */
const PRESENCE_GRACE_MS = 35_000
/**
 * Ask grace: an ask that arrives in the re-arm gap must still be delivered.
 * This is short — after it, a closed IDE fails fast instead of holding the ask
 * for its full timeout (which used to be 20 s per auto-context refresh).
 */
const NO_TAKER_STALE_MS = 5_000
/** Hard cap on outstanding asks; excess callers are rejected instead of queued. */
const DEFAULT_MAX_PENDING = 256

export type InboxJobState = 'queued' | 'taken' | 'settled'

/** AO-17 P0 (plan 33 §5.3): dispatch target + required capability class carried on every job. */
export type CapabilityRequired = 'ui' | 'headless' | 'any'

export interface CapabilityTarget {
	windowId?: string
	workspace?: string
}

export interface IdeCapabilityJob {
	id: string
	capability: string
	args: unknown
	enqueuedAt: number
	target?: CapabilityTarget
	required?: CapabilityRequired
}

interface Job extends IdeCapabilityJob {
	state: InboxJobState
	noTakerDeadline: number | null
	timeoutTimer: ReturnType<typeof setTimeout> | undefined
	onAbort?: () => void
	signal?: AbortSignal
	timeoutMs: number
	/** Worker that took the job (e.g. `win:<windowId>`), for workerId-checked completion. */
	workerId?: string
	resolve: (value: unknown) => void
	reject: (error: Error) => void
}

interface Poller {
	resolve: (job: IdeCapabilityJob | null) => void
	timer: ReturnType<typeof setTimeout> | undefined
	/** Worker identity (e.g. `win:<windowId>`), recorded on the taken job for completion check. */
	workerId?: string
}

/** The only legal job-state transitions (queued → taken → settled). */
const JOB_TRANSITIONS: Readonly<Record<InboxJobState, readonly InboxJobState[]>> = {
	queued: ['taken', 'settled'],
	taken: ['settled'],
	settled: [],
}

function toJobView(job: Job): IdeCapabilityJob {
	const view: IdeCapabilityJob = { id: job.id, capability: job.capability, args: job.args, enqueuedAt: job.enqueuedAt }
	if (job.target !== undefined) view.target = { ...job.target }
	if (job.required !== undefined) view.required = job.required
	return view
}

function normaliseWorkerId(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function normaliseTarget(value: unknown): CapabilityTarget | undefined {
	if (value === null || typeof value !== 'object') return undefined
	const raw = value as { windowId?: unknown, workspace?: unknown }
	const target: CapabilityTarget = {}
	if (typeof raw.windowId === 'string' && raw.windowId.trim().length > 0) target.windowId = raw.windowId.trim()
	if (typeof raw.workspace === 'string' && raw.workspace.trim().length > 0) target.workspace = raw.workspace.trim()
	return target.windowId !== undefined || target.workspace !== undefined ? target : undefined
}

export function createInbox(options: { askTimeoutMs?: number, pollTimeoutMs?: number, noTakerGraceMs?: number, maxPending?: number } = {}) {
	const askTimeoutMs = typeof options.askTimeoutMs === 'number' ? options.askTimeoutMs : DEFAULT_ASK_TIMEOUT_MS
	const pollTimeoutMs = typeof options.pollTimeoutMs === 'number' ? options.pollTimeoutMs : DEFAULT_POLL_TIMEOUT_MS
	const noTakerGraceMs = typeof options.noTakerGraceMs === 'number' ? options.noTakerGraceMs : DEFAULT_NO_TAKER_GRACE_MS
	const maxPending = Number.isFinite(options.maxPending) && options.maxPending >= 1
		? Math.floor(options.maxPending)
		: DEFAULT_MAX_PENDING

	/** THE single source of truth for jobs (queued / taken / settled). */
	const jobs = new Map<string, Job>()
	/** ids of jobs still queued — ask order; taken jobs are removed here. */
	const queue: string[] = []
	/** Waiting IDE long-poll takers. */
	const pollers: Poller[] = []
	const presenceListeners = new Set<(live: boolean) => void>()
	const notifyListeners = new Set<(event: { kind: string }) => void>()
	let disposed = false
	let lastTakerAt = 0
	let presenceLive = false
	/** AO-17 P2 batch 32 (plan 33 §5.3): last anonymous inbox long-poll — the single inbox consumer (IDE main, which owns the headless executor + LSH) is alive and can serve headless:* jobs. */
	let headlessLastPollAt = 0
	/** AO-17 P0 (plan 33 §5.3): per-window presence — last take time keyed by workerId (win:<id>). */
	const windowPresence = new Map<string, number>()
	const windowPresenceListeners = new Set<(snapshot: { windows: Array<{ workerId: string, live: boolean }>, headlessReady: boolean }) => void>()
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let presenceIdleTimer: ReturnType<typeof setTimeout> | undefined
	/** ONE queue-level no-taker scan timer for the whole inbox. */
	let noTakerScanTimer: ReturnType<typeof setTimeout> | undefined
	let noTakerScanDeadline: number | null = null

	function hasPoller() {
		return pollers.length > 0
	}

	function lastTakerWithin(ms: number) {
		return lastTakerAt > 0 && Date.now() - lastTakerAt < ms
	}

	/** Stable "IDE is present" signal for lazy tool registration. */
	function isLive() {
		return hasPoller() || lastTakerWithin(PRESENCE_GRACE_MS)
	}

	/**
	 * Whether an ask can still be delivered: a live poller, or a take recent
	 * enough that the IDE is mid-re-arm. `noTakerGraceMs` is this short window
	 * (default 2 s); presence uses the much longer `PRESENCE_GRACE_MS`.
	 */
	function canAcceptAsk() {
		return hasPoller() || lastTakerWithin(noTakerGraceMs)
	}

	function publishPresence() {
		const next = !disposed && isLive()
		if (next === presenceLive) return
		presenceLive = next
		for (const listener of [...presenceListeners]) {
			try {
				listener(presenceLive)
			} catch {
				/* presence listeners must not break inbox */
			}
		}
	}

	/** Per-window presence view (plan 33 §5.3): one live flag per workerId; headlessReady stays false until P1. */
	function presenceSnapshot() {
		const now = Date.now()
		const windows: Array<{ workerId: string, live: boolean }> = []
		for (const [workerId, at] of windowPresence) {
			windows.push({ workerId, live: !disposed && now - at < PRESENCE_GRACE_MS })
		}
		return { live: !disposed && isLive(), windows, headlessReady: headlessReady() }
	}

	/** AO-17 P2 batch 32: the windowless executor can answer headless jobs while the IDE main loop keeps polling the inbox (no workerId = main, the single consumer). */
	function headlessReady() {
		return !disposed && headlessLastPollAt > 0 && Date.now() - headlessLastPollAt < PRESENCE_GRACE_MS
	}

	function publishWindowPresence() {
		const snapshot = presenceSnapshot()
		for (const listener of [...windowPresenceListeners]) {
			try { listener(snapshot) } catch { /* presence listeners must not break inbox */ }
		}
	}

	function subscribeWindowPresence(listener: (snapshot: { windows: Array<{ workerId: string, live: boolean }>, headlessReady: boolean }) => void) {
		if (typeof listener !== 'function') return () => {}
		windowPresenceListeners.add(listener)
		try { listener(presenceSnapshot()) } catch { /* ignore */ }
		return () => { windowPresenceListeners.delete(listener) }
	}

	function schedulePresenceIdle() {
		if (presenceIdleTimer !== undefined) clearTimeout(presenceIdleTimer)
		presenceIdleTimer = setTimeout(() => {
			presenceIdleTimer = undefined
			publishPresence()
		}, NO_TAKER_STALE_MS + 50)
	}

	/** Move a job along its only legal state path; an illegal edge is a programming error. */
	function transition(job: Job, next: InboxJobState): void {
		if (!JOB_TRANSITIONS[job.state].includes(next)) {
			throw new DshIdeError('inbox.illegal-transition', `dsh-ide inbox job ${job.id}: illegal state transition ${job.state} -> ${next}`)
		}
		job.state = next
	}

	/** Earliest noTakerDeadline among jobs that are still queued (queue-only scan view). */
	function nextNoTakerDeadline(): number | null {
		let earliest: number | null = null
		for (const id of queue) {
			const job = jobs.get(id)
			if (job === undefined || job.state !== 'queued' || job.noTakerDeadline === null) continue
			if (earliest === null || job.noTakerDeadline < earliest) earliest = job.noTakerDeadline
		}
		return earliest
	}

	function clearNoTakerScan() {
		if (noTakerScanTimer !== undefined) clearTimeout(noTakerScanTimer)
		noTakerScanTimer = undefined
		noTakerScanDeadline = null
	}

	/** Re-arm the ONE queue-level scan timer to the earliest queued deadline. */
	function rescheduleNoTakerScan() {
		const next = nextNoTakerDeadline()
		if (next === null) {
			clearNoTakerScan()
			return
		}
		if (noTakerScanTimer !== undefined && noTakerScanDeadline !== null && noTakerScanDeadline <= next) return
		if (noTakerScanTimer !== undefined) clearTimeout(noTakerScanTimer)
		noTakerScanDeadline = next
		noTakerScanTimer = setTimeout(scanNoTakerDeadlines, Math.max(0, next - Date.now()))
	}

	/** Queue-level scan: walks ONLY ids still in queue (taken jobs left queue, cannot be hit). */
	function scanNoTakerDeadlines() {
		noTakerScanTimer = undefined
		noTakerScanDeadline = null
		const now = Date.now()
		for (const id of [...queue]) {
			const job = jobs.get(id)
			if (job === undefined || job.state !== 'queued' || job.noTakerDeadline === null) continue
			if (job.noTakerDeadline <= now) {
				settle(job, {
					ok: false,
					error: new DshIdeError('inbox.no-taker', `IDE did not answer ${job.capability} within ${job.timeoutMs}ms: no editor peer is polling. Open the Editor from the session menu and retry.`),
				})
			}
		}
		rescheduleNoTakerScan()
	}

	/**
	 * The ONE settlement path (idempotent): deletes the job, removes its queue
	 * id, clears its total-timeout timer, unbinds the abort listener and
	 * resolves/rejects exactly once.
	 */
	function settle(job: Job, outcome: { ok: boolean; value?: unknown; error?: Error }): boolean {
		if (job.state === 'settled') return false
		transition(job, 'settled')
		jobs.delete(job.id)
		const index = queue.indexOf(job.id)
		if (index >= 0) queue.splice(index, 1)
		if (job.timeoutTimer !== undefined) clearTimeout(job.timeoutTimer)
		if (job.signal !== undefined && job.onAbort !== undefined) job.signal.removeEventListener('abort', job.onAbort)
		job.noTakerDeadline = null
		rescheduleNoTakerScan()
		if (outcome.ok) job.resolve(outcome.value)
		else job.reject(outcome.error as Error)
		return true
	}

	/**
	 * The ONE delivery path: hand the next queued job to one poller.
	 * Both the synchronous take() branch and wakePoller() funnel through here.
	 */
	function deliverNext(poller: Poller): boolean {
		while (queue.length > 0) {
			const id = queue.shift()
			if (id === undefined) break
			const job = jobs.get(id)
			if (job === undefined || job.state !== 'queued') continue
			transition(job, 'taken')
			job.noTakerDeadline = null
			if (poller.workerId !== undefined) job.workerId = poller.workerId
			if (poller.timer !== undefined) clearTimeout(poller.timer)
			rescheduleNoTakerScan()
			poller.resolve(toJobView(job))
			return true
		}
		return false
	}

	/**
	 * Host tool execute: enqueue a capability call and wait for the IDE result.
	 * @param capability
	 * @param args
	 * @param exec
	 */
	function ask(capability: string, args: unknown = {}, exec: { signal?: AbortSignal, timeoutMs?: number, target?: CapabilityTarget, required?: CapabilityRequired } = {}) {
		if (disposed) {
			return Promise.reject(new DshIdeError('inbox.disposed', 'dsh-ide inbox is disposed'))
		}
		if (typeof capability !== 'string' || capability.length === 0) {
			return Promise.reject(new DshIdeError('inbox.invalid-capability', 'capability name is required'))
		}
		if (queue.length >= maxPending) {
			return Promise.reject(new DshIdeError('inbox.queue-full',
				`dsh-ide inbox queue is full (${queue.length}/${maxPending}); IDE is not draining requests`,
			))
		}

		const id = randomUUID()
		const raw = exec.timeoutMs
		const timeoutMs = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 2_147_483_647) : askTimeoutMs
		const signal = exec.signal

		return new Promise((resolve, reject) => {
			const job: Job = {
				id,
				capability,
				args: args ?? {},
				enqueuedAt: Date.now(),
				target: normaliseTarget(exec.target),
				required: exec.required === 'ui' || exec.required === 'headless' || exec.required === 'any' ? exec.required : undefined,
				state: 'queued',
				noTakerDeadline: null,
				timeoutTimer: undefined,
				timeoutMs,
				resolve,
				reject,
			}

			job.timeoutTimer = setTimeout(() => {
				if (job.state === 'settled') return
				settle(job, { ok: false, error: new DshIdeError('inbox.timeout', `IDE did not answer ${capability} within ${timeoutMs}ms. Open the Editor from the session menu and retry.`) })
			}, timeoutMs)

			const onAbort = () => {
				if (job.state === 'settled') return
				settle(job, { ok: false, error: new DshIdeError('inbox.cancelled', `IDE capability ${capability} was cancelled`) })
			}
			job.onAbort = onAbort

			if (signal !== undefined) {
				if (signal.aborted) {
					clearTimeout(job.timeoutTimer)
					reject(new DshIdeError('inbox.cancelled', `IDE capability ${capability} was cancelled`))
					return
				}
				job.signal = signal
				signal.addEventListener('abort', onAbort, { once: true })
			}

			jobs.set(id, job)
			queue.push(id)

			// No deliverable poller right now: fail fast after the short re-arm
			// grace instead of holding the ask for its full timeout. The grace
			// covers a long-poll that just returned (the IDE re-arms immediately);
			// a closed IDE is past it and answers "no editor peer is polling".
			if (!canAcceptAsk()) {
				job.noTakerDeadline = Date.now() + Math.max(1, Math.min(noTakerGraceMs, timeoutMs))
				rescheduleNoTakerScan()
			}

			if (pollers.length > 0) {
				const poller = pollers.shift()
				if (poller !== undefined) deliverNext(poller)
			}
		})
	}

	/**
	 * IDE long-poll: returns one job, or null when the wait times out empty.
	 * @param timeoutMs
	 * @returns
	 */
	function take(timeoutMs = pollTimeoutMs, options: { workerId?: string } = {}): Promise<IdeCapabilityJob | null> {
		if (disposed) return Promise.resolve(null)
		lastTakerAt = Date.now()
		const takerWorker = normaliseWorkerId(options.workerId)
		if (takerWorker !== undefined) {
			windowPresence.set(takerWorker, lastTakerAt)
			publishWindowPresence()
		} else {
			// AO-17 P2 batch 32: anonymous take = IDE main's single inbox consumer (headless executor + LSH alive).
			headlessLastPollAt = lastTakerAt
			publishWindowPresence()
		}
		if (presenceIdleTimer !== undefined) {
			clearTimeout(presenceIdleTimer)
			presenceIdleTimer = undefined
		}
		publishPresence()

		return new Promise((resolve) => {
			const poller: Poller = { resolve: (job) => resolve(job), timer: undefined, workerId: normaliseWorkerId(options.workerId) }
			if (deliverNext(poller)) {
				schedulePresenceIdle()
				return
			}
			const timer = setTimeout(() => {
				const index = pollers.findIndex(entry => entry.resolve === poller.resolve)
				if (index >= 0) pollers.splice(index, 1)
				schedulePresenceIdle()
				publishPresence()
				resolve(null)
			}, timeoutMs)
			poller.timer = timer
			pollers.push(poller)
			publishPresence()
		})
	}

	/**
	 * IDE long-poll presence for lazy `ide.*` tool registration.
	 * `listener(true)` while an editor is polling (or within the stale grace);
	 * `listener(false)` once the IDE has been silent long enough.
	 */
	function subscribePresence(listener: (live: boolean) => void) {
		if (typeof listener !== 'function') return () => {}
		presenceListeners.add(listener)
		try {
			listener(presenceLive)
		} catch {
			/* ignore */
		}
		return () => {
			presenceListeners.delete(listener)
		}
	}

	/**
	 * IDE→Host fire-and-forget events (editor context dirty, …).
	 */
	function subscribeNotify(listener: (event: { kind: string, windowId?: number, workspace?: string }) => void) {
		if (typeof listener !== 'function') return () => {}
		notifyListeners.add(listener)
		return () => {
			notifyListeners.delete(listener)
		}
	}

	/**
	 * Accept one IDE notify body and fan out to Host listeners.
	 */
	function notify(body: { kind?: unknown, windowId?: unknown, workspace?: unknown }) {
		if (disposed) return { ok: false, error: 'inbox disposed' }
		if (body === null || typeof body !== 'object' || typeof body.kind !== 'string' || body.kind.length === 0) {
			return { ok: false, error: 'kind is required' }
		}
		// AO-17 P0: carry the sender window identity + workspace (optional, additive).
		const event: { kind: string, windowId?: number, workspace?: string } = { kind: body.kind }
		if (Number.isInteger((body as { windowId?: unknown }).windowId)) event.windowId = (body as { windowId: number }).windowId
		if (typeof (body as { workspace?: unknown }).workspace === 'string' && ((body as { workspace: string }).workspace).trim().length > 0) event.workspace = (body as { workspace: string }).workspace.trim()
		for (const listener of [...notifyListeners]) {
			try {
				listener(event)
			} catch {
				/* notify listeners must not break inbox */
			}
		}
		return { ok: true }
	}

	/**
	 * IDE posts the tool result (or error) for a job id.
	 */
	function complete(body: { id: string, ok: boolean, value?: unknown, error?: string, workerId?: string, code?: string, retryable?: boolean }) {
		if (disposed) return { ok: false, error: 'inbox disposed' }
		if (body === null || typeof body !== 'object' || typeof body.id !== 'string') {
			return { ok: false, error: 'id is required' }
		}
		const job = jobs.get(body.id)
		if (job === undefined) {
			return { ok: false, error: 'unknown or expired job id' }
		}
		// AO-17 P0 (plan 33 §5.3): a result may only settle the job taken by that worker.
		const claimant = normaliseWorkerId(body.workerId)
		if (claimant !== undefined && job.workerId !== undefined && claimant !== job.workerId) {
			return { ok: false, error: `workerId mismatch for job ${body.id}` }
		}
		if (claimant !== undefined && job.workerId === undefined) job.workerId = claimant
		if (job.state === 'queued') transition(job, 'taken')
		if (body.ok === true) {
			settle(job, { ok: true, value: body.value ?? null })
		} else {
			settle(job, { ok: false, error: new DshIdeError('inbox.remote-error', typeof body.error === 'string' && body.error.length > 0
				? body.error
				: `IDE capability failed for ${body.id}`, { retryable: body.retryable === true, ...(typeof body.code === 'string' && body.code.length > 0 ? { failureClass: body.code } : {}) }) })
		}
		return { ok: true }
	}

	function dispose() {
		if (disposed) return
		disposed = true
		if (presenceIdleTimer !== undefined) {
			clearTimeout(presenceIdleTimer)
			presenceIdleTimer = undefined
		}
		clearNoTakerScan()
		for (const poller of pollers.splice(0)) {
			if (poller.timer !== undefined) clearTimeout(poller.timer)
			poller.resolve(null)
		}
		for (const job of [...jobs.values()]) {
			settle(job, { ok: false, error: new DshIdeError('inbox.disposed', 'dsh-ide inbox disposed') })
		}
		queue.length = 0
		publishPresence()
		publishWindowPresence()
		presenceListeners.clear()
		windowPresenceListeners.clear()
		notifyListeners.clear()
	}

	function snapshot() {
		return {
			pending: queue.length,
			waiters: jobs.size,
			pollers: pollers.length,
			disposed,
			live: presenceLive,
			// AO-17 P0 per-window presence (additive; `live` stays the aggregate boolean).
			windows: presenceSnapshot().windows,
			headlessReady: presenceSnapshot().headlessReady,
		}
	}

	return { ask, take, complete, dispose, snapshot, isLive, subscribePresence, subscribeWindowPresence, presenceSnapshot, subscribeNotify, notify }
}
