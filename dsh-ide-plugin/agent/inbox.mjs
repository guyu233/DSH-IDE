/**
 * Reverse capability inbox: Host tools enqueue work; the IDE long-polls and
 * posts results. Credentials stay in the main process / Peer layer — this
 * module only queues JSON (ask / take / complete).
 */
import { randomUUID } from 'node:crypto'

const DEFAULT_ASK_TIMEOUT_MS = 30_000
const DEFAULT_POLL_TIMEOUT_MS = 25_000
/** An open IDE long-polls continuously; this grace covers a peer that is just starting. */
const DEFAULT_NO_TAKER_GRACE_MS = 2_000
/** A long-poll can legitimately sit idle for its 25s window; only a longer silence means no IDE. */
const NO_TAKER_STALE_MS = 35_000

/**
 * @typedef {{
 *   id: string,
 *   capability: string,
 *   args: unknown,
 *   enqueuedAt: number,
 * }} IdeCapabilityJob
 */

export function createInbox(options = {}) {
	const askTimeoutMs = typeof options.askTimeoutMs === 'number' ? options.askTimeoutMs : DEFAULT_ASK_TIMEOUT_MS
	const pollTimeoutMs = typeof options.pollTimeoutMs === 'number' ? options.pollTimeoutMs : DEFAULT_POLL_TIMEOUT_MS
	const noTakerGraceMs = typeof options.noTakerGraceMs === 'number' ? options.noTakerGraceMs : DEFAULT_NO_TAKER_GRACE_MS

	/** @type {IdeCapabilityJob[]} */
	const pending = []
	/** @type {Map<string, { resolve: (v: unknown) => void, reject: (e: Error) => void, timer: NodeJS.Timeout, noTakerTimer?: NodeJS.Timeout, onAbort?: () => void }>} */
	const waiters = new Map()
	/** @type {Array<{ resolve: (job: IdeCapabilityJob | null) => void, timer: NodeJS.Timeout }>} */
	const pollers = []
	/** @type {Set<(live: boolean) => void>} */
	const presenceListeners = new Set()
	let disposed = false
	let lastTakerAt = 0
	let presenceLive = false
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let presenceIdleTimer

	function isLive() {
		return pollers.length > 0 || (lastTakerAt > 0 && Date.now() - lastTakerAt < NO_TAKER_STALE_MS)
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

	function schedulePresenceIdle() {
		if (presenceIdleTimer !== undefined) clearTimeout(presenceIdleTimer)
		presenceIdleTimer = setTimeout(() => {
			presenceIdleTimer = undefined
			publishPresence()
		}, NO_TAKER_STALE_MS + 50)
	}

	function wakePoller() {
		if (pending.length === 0 || pollers.length === 0) return
		const job = pending.shift()
		const poller = pollers.shift()
		if (job === undefined || poller === undefined) return
		clearTimeout(poller.timer)
		const waiter = waiters.get(job.id)
		if (waiter?.noTakerTimer !== undefined) {
			clearTimeout(waiter.noTakerTimer)
			waiter.noTakerTimer = undefined
		}
		poller.resolve(job)
	}

	/**
	 * Host tool execute: enqueue a capability call and wait for the IDE result.
	 * @param {string} capability
	 * @param {unknown} args
	 * @param {{ signal?: AbortSignal, timeoutMs?: number }} [exec]
	 */
	function ask(capability, args = {}, exec = {}) {
		if (disposed) {
			return Promise.reject(new Error('dsh-ide inbox is disposed'))
		}
		if (typeof capability !== 'string' || capability.length === 0) {
			return Promise.reject(new Error('capability name is required'))
		}

		const id = randomUUID()
		const timeoutMs = typeof exec.timeoutMs === 'number' ? exec.timeoutMs : askTimeoutMs
		const signal = exec.signal

		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				const waiter = waiters.get(id)
				waiters.delete(id)
				if (waiter?.noTakerTimer !== undefined) clearTimeout(waiter.noTakerTimer)
				const index = pending.findIndex(job => job.id === id)
				if (index >= 0) pending.splice(index, 1)
				reject(new Error(`IDE did not answer ${capability} within ${timeoutMs}ms. Open the Editor from the session menu and retry.`))
			}, timeoutMs)

			const onAbort = () => {
				const waiter = waiters.get(id)
				waiters.delete(id)
				clearTimeout(timer)
				if (waiter?.noTakerTimer !== undefined) clearTimeout(waiter.noTakerTimer)
				const index = pending.findIndex(job => job.id === id)
				if (index >= 0) pending.splice(index, 1)
				reject(new Error(`IDE capability ${capability} was cancelled`))
			}

			if (signal !== undefined) {
				if (signal.aborted) {
					clearTimeout(timer)
					reject(new Error(`IDE capability ${capability} was cancelled`))
					return
				}
				signal.addEventListener('abort', onAbort, { once: true })
			}

			waiters.set(id, {
				resolve: (value) => {
					if (signal !== undefined) signal.removeEventListener('abort', onAbort)
					clearTimeout(timer)
					const waiter = waiters.get(id)
					if (waiter?.noTakerTimer !== undefined) clearTimeout(waiter.noTakerTimer)
					resolve(value)
				},
				reject: (error) => {
					if (signal !== undefined) signal.removeEventListener('abort', onAbort)
					clearTimeout(timer)
					const waiter = waiters.get(id)
					if (waiter?.noTakerTimer !== undefined) clearTimeout(waiter.noTakerTimer)
					reject(error)
				},
				timer,
				onAbort,
			})

			pending.push({
				id,
				capability,
				args: args ?? {},
				enqueuedAt: Date.now(),
			})

			// No editor is polling: fail quickly instead of holding every model
			// tool for the full ask timeout while the IDE is closed.
			if (pollers.length === 0 && Date.now() - lastTakerAt > NO_TAKER_STALE_MS) {
				const waiter = waiters.get(id)
				const noTakerTimer = setTimeout(() => {
					const current = waiters.get(id)
					if (current === undefined) return
					waiters.delete(id)
					clearTimeout(timer)
					const index = pending.findIndex(job => job.id === id)
					if (index >= 0) pending.splice(index, 1)
					reject(new Error(
						`IDE did not answer ${capability} within ${timeoutMs}ms: no editor peer is polling. Open the Editor from the session menu and retry.`,
					))
				}, Math.max(1, Math.min(noTakerGraceMs, timeoutMs)))
				if (waiter !== undefined) waiter.noTakerTimer = noTakerTimer
			}
			wakePoller()
		})
	}

	/**
	 * IDE long-poll: returns one job, or null when the wait times out empty.
	 * @param {number} [timeoutMs]
	 * @returns {Promise<IdeCapabilityJob | null>}
	 */
	function take(timeoutMs = pollTimeoutMs) {
		if (disposed) return Promise.resolve(null)
		lastTakerAt = Date.now()
		if (presenceIdleTimer !== undefined) {
			clearTimeout(presenceIdleTimer)
			presenceIdleTimer = undefined
		}
		publishPresence()
		if (pending.length > 0) {
			schedulePresenceIdle()
			return Promise.resolve(pending.shift() ?? null)
		}
		return new Promise((resolve) => {
			const timer = setTimeout(() => {
				const index = pollers.findIndex(entry => entry.resolve === resolve)
				if (index >= 0) pollers.splice(index, 1)
				schedulePresenceIdle()
				publishPresence()
				resolve(null)
			}, timeoutMs)
			pollers.push({ resolve, timer })
			publishPresence()
		})
	}

	/**
	 * IDE long-poll presence for lazy `ide.*` tool registration.
	 * `listener(true)` while an editor is polling (or within the stale grace);
	 * `listener(false)` once the IDE has been silent long enough.
	 * @param {(live: boolean) => void} listener
	 * @returns {() => void}
	 */
	function subscribePresence(listener) {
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
	 * IDE posts the tool result (or error) for a job id.
	 * @param {{ id: string, ok: boolean, value?: unknown, error?: string }} body
	 */
	function complete(body) {
		if (disposed) return { ok: false, error: 'inbox disposed' }
		if (body === null || typeof body !== 'object' || typeof body.id !== 'string') {
			return { ok: false, error: 'id is required' }
		}
		const waiter = waiters.get(body.id)
		if (waiter === undefined) {
			return { ok: false, error: 'unknown or expired job id' }
		}
		waiters.delete(body.id)
		if (waiter.noTakerTimer !== undefined) clearTimeout(waiter.noTakerTimer)
		if (body.ok === true) {
			waiter.resolve(body.value ?? null)
		} else {
			waiter.reject(new Error(typeof body.error === 'string' && body.error.length > 0
				? body.error
				: `IDE capability failed for ${body.id}`))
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
		for (const poller of pollers.splice(0)) {
			clearTimeout(poller.timer)
			poller.resolve(null)
		}
		pending.length = 0
		for (const [id, waiter] of waiters) {
			waiters.delete(id)
			if (waiter.noTakerTimer !== undefined) clearTimeout(waiter.noTakerTimer)
			waiter.reject(new Error('dsh-ide inbox disposed'))
		}
		publishPresence()
		presenceListeners.clear()
	}

	function snapshot() {
		return {
			pending: pending.length,
			waiters: waiters.size,
			pollers: pollers.length,
			disposed,
			live: presenceLive,
		}
	}

	return { ask, take, complete, dispose, snapshot, subscribePresence }
}
