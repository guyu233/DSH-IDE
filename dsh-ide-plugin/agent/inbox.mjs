/**
 * Reverse capability inbox: Host tools enqueue work; the IDE long-polls and
 * posts results. Credentials stay in the main process / Peer layer — this
 * module only queues JSON (ask / take / complete).
 */
import { randomUUID } from 'node:crypto'

const DEFAULT_ASK_TIMEOUT_MS = 30_000
const DEFAULT_POLL_TIMEOUT_MS = 25_000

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

	/** @type {IdeCapabilityJob[]} */
	const pending = []
	/** @type {Map<string, { resolve: (v: unknown) => void, reject: (e: Error) => void, timer: NodeJS.Timeout, onAbort?: () => void }>} */
	const waiters = new Map()
	/** @type {Array<{ resolve: (job: IdeCapabilityJob | null) => void, timer: NodeJS.Timeout }>} */
	const pollers = []
	let disposed = false

	function wakePoller() {
		if (pending.length === 0 || pollers.length === 0) return
		const job = pending.shift()
		const poller = pollers.shift()
		if (job === undefined || poller === undefined) return
		clearTimeout(poller.timer)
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
				waiters.delete(id)
				const index = pending.findIndex(job => job.id === id)
				if (index >= 0) pending.splice(index, 1)
				reject(new Error(`IDE did not answer ${capability} within ${timeoutMs}ms. Open the Editor from the session menu and retry.`))
			}, timeoutMs)

			const onAbort = () => {
				waiters.delete(id)
				clearTimeout(timer)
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
					resolve(value)
				},
				reject: (error) => {
					if (signal !== undefined) signal.removeEventListener('abort', onAbort)
					clearTimeout(timer)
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
		if (pending.length > 0) {
			return Promise.resolve(pending.shift() ?? null)
		}
		return new Promise((resolve) => {
			const timer = setTimeout(() => {
				const index = pollers.findIndex(entry => entry.resolve === resolve)
				if (index >= 0) pollers.splice(index, 1)
				resolve(null)
			}, timeoutMs)
			pollers.push({ resolve, timer })
		})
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
		for (const poller of pollers.splice(0)) {
			clearTimeout(poller.timer)
			poller.resolve(null)
		}
		pending.length = 0
		for (const [id, waiter] of waiters) {
			waiters.delete(id)
			waiter.reject(new Error('dsh-ide inbox disposed'))
		}
	}

	function snapshot() {
		return {
			pending: pending.length,
			waiters: waiters.size,
			pollers: pollers.length,
			disposed,
		}
	}

	return { ask, take, complete, dispose, snapshot }
}
