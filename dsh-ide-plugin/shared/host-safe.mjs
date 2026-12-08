/**
 * Host isolation: dsh-ide faults stay inside the plugin.
 *
 * Sync throw during Cordis `apply` / inject (caught by the plugin loader) is
 * allowed — that is "enable failed" with a message, not a Host crash.
 *
 * Forbidden: uncaughtException / unhandledRejection / queueMicrotask(throw) /
 * async callback throws that escape to the Desktop Host process.
 */
import { trace } from './trace.mjs'

/**
 * @param {unknown} error
 * @returns {string}
 */
export function formatPluginError(error) {
	if (error == null) return '(unknown error)'
	if (typeof error === 'string') return error
	const message = error?.message != null ? String(error.message) : String(error)
	const stack = typeof error?.stack === 'string' ? error.stack : ''
	const cause = error?.cause != null
		? `\ncause: ${formatPluginError(error.cause)}`
		: ''
	return stack && stack.includes(message) ? `${stack}${cause}` : `${message}${stack ? `\n${stack}` : ''}${cause}`
}

/**
 * Append a detailed fault line. Never throws.
 * @param {string} where short locus (e.g. `L4/tools`, `L3/discovery`)
 * @param {unknown} error
 * @param {{ detail?: string }} [extra]
 */
export function reportPluginFault(where, error, extra = {}) {
	const detail = typeof extra.detail === 'string' && extra.detail ? ` ${extra.detail}` : ''
	try {
		trace(`PLUGIN FAULT [${where}]${detail}: ${formatPluginError(error)}`)
	} catch {
		/* tracing itself must never escalate */
	}
}

/**
 * Run sync work; on failure report and return fallback (default undefined).
 * Does not rethrow — use only on paths that must not kill Host (async/event).
 * @template T
 * @param {string} where
 * @param {() => T} fn
 * @param {T} [fallback]
 * @returns {T}
 */
export function hostSafeSync(where, fn, fallback = undefined) {
	try {
		return fn()
	} catch (error) {
		reportPluginFault(where, error)
		return fallback
	}
}

/**
 * Attach a catch that reports and never rethrows. Returns the same promise.
 * @param {string} where
 * @param {Promise<unknown>} promise
 * @returns {Promise<unknown>}
 */
export function hostSafePromise(where, promise) {
	return Promise.resolve(promise).catch((error) => {
		reportPluginFault(where, error)
		return undefined
	})
}

/**
 * Wrap an event/async callback so thrown errors become PLUGIN FAULT lines.
 * @template {(...args: any[]) => any} F
 * @param {string} where
 * @param {F} fn
 * @returns {F}
 */
export function hostSafeCallback(where, fn) {
	return /** @type {F} */ ((...args) => {
		try {
			const result = fn(...args)
			if (result != null && typeof result.then === 'function') {
				return hostSafePromise(where, result)
			}
			return result
		} catch (error) {
			reportPluginFault(where, error)
			return undefined
		}
	})
}
