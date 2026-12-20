// Host catalog part 50 (busRequest + eager workspace face).
// The IDE MIME DnD adapter now lives in Workbench:
//   packages/workbench/src/vs/dsh/surfaces/conversation/browser/ideMimeDnd.ts
// and is embedded into catalog/client.js at build time (single source of truth).

let workspacePath = null

/** W3 bridge bus: Host control route (DSH_SESSION.bus); clientRequestSchema in → serverResponseSchema out. */
const DSH_IDE_BUS_ROUTE = '/dsh-ide/ide/bus'

let busRpcSeq = 0

function nextBusRpcId() {
	busRpcSeq += 1
	return 'bus-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '-' + busRpcSeq.toString(36)
}

function busError(code, message, details) {
	return {
		ok: false,
		error: { code, message, details: Object.assign({ phase: 'dispatch', retryable: false, commandId: null }, details || {}) },
	}
}

/**
 * Send one clientRequestSchema envelope to the Host bridge bus and await the
 * serverResponseSchema envelope. Association is by rpcId; a local timer
 * synthesizes timeout (the late reply is dropped). No zod here — the Host
 * validator is the one authoritative envelope check (08 §2.2).
 *
 * @param {string} method workbench command id (pass-through, no whitelist)
 * @param {{args: unknown[]}} [payload]
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<{ok: true, value: unknown} | {ok: false, error: {code: string, message: string, details: object}}>}
 */
async function busRequest(method, payload, options) {
	const id = typeof method === 'string' ? method.trim() : ''
	if (id.length === 0) return busError('invalid-payload', 'bus method must be a non-empty string', { phase: 'validate' })
	const timeoutMs = options && typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 5000
	const signal = options && options.signal
	if (signal && signal.aborted) return busError('cancelled', 'bus request was cancelled', { phase: 'wait', commandId: id })
	const rpcId = nextBusRpcId()
	const envelope = { type: 'client-request', rpcId, method: id, payload: payload === undefined ? { args: [] } : payload }
	const controller = typeof AbortController === 'function' ? new AbortController() : undefined
	let timer
	const timeout = new Promise((resolve) => {
		timer = setTimeout(() => {
			try { controller?.abort() } catch { /* ignore */ }
			resolve(busError('timeout', 'bus request timed out after ' + timeoutMs + 'ms', { phase: 'wait', retryable: true, commandId: id }))
		}, timeoutMs)
	})
	const work = (async () => {
		try {
			const response = await fetch(DSH_IDE_BUS_ROUTE, {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify(envelope),
				signal: controller?.signal,
			})
			let body
			try { body = await response.json() } catch { body = undefined }
			if (response.ok !== true) {
				const message = body && typeof body.message === 'string' ? body.message : 'bus route answered ' + response.status
				return busError('surface-unavailable', message, { commandId: id })
			}
			if (!body || typeof body !== 'object' || body.type !== 'server-response' || body.rpcId !== rpcId || !body.result || typeof body.result.ok !== 'boolean') {
				return busError('internal', 'bus response is not a serverResponseSchema envelope', { phase: 'settle', commandId: id })
			}
			return body.result
		} catch {
			return busError('surface-unavailable', 'IDE bridge is not available', { commandId: id })
		}
	})()
	const cancelled = new Promise((resolve) => {
		if (!signal || typeof signal.addEventListener !== 'function') return
		signal.addEventListener('abort', () => resolve(busError('cancelled', 'bus request was cancelled', { phase: 'wait', commandId: id })), { once: true })
	})
	try {
		return await Promise.race([work, timeout, cancelled])
	} finally {
		clearTimeout(timer)
	}
}

/**
 * Eager workspace + command face (no Cordis). Full Chip/compose API is layered
 * on by {@link installBridge} once `apply` runs.
 */
function installWorkspaceFace() {
	const existing = window.__DSH_IDE__
	if (existing && typeof existing.setWorkspace === 'function' && typeof existing.getWorkspace === 'function'
		&& typeof existing.compose === 'function') {
		return
	}
	const face = {
		// Required by workbench getDshClientBridge() — full compose focus lands in installBridge.
		focus() {
			return false
		},
		setWorkspace(path) {
			if (path === null || path === undefined || (typeof path === 'string' && path.trim().length === 0)) {
				if (workspacePath === null) return true
				workspacePath = null
				window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path: null } }))
				return true
			}
			if (typeof path !== 'string') return false
			if (workspacePath === path) return true
			workspacePath = path
			window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path } }))
			return true
		},
		getWorkspace() {
			return workspacePath
		},
		/** W3 bridge bus main entry: clientRequestSchema → serverResponse (Promise, never throws). */
		request(method, payload, options) {
			return busRequest(method, payload, options)
		},
		/** Run one workbench command over the bus: payload {args} → Promise<{ok,value}|{ok,error}>. */
		runCommand(id, ...args) {
			if (typeof id !== 'string' || id.trim().length === 0) {
				return Promise.resolve(busError('invalid-payload', 'command id must be a non-empty string', { phase: 'validate' }))
			}
			return busRequest(id, { args })
		},
		/** Whether the workbench has registered this command id (bus request dsh.ide.hasCommand). */
		hasCommand(id) {
			if (typeof id !== 'string' || id.trim().length === 0) return Promise.resolve(false)
			return busRequest('dsh.ide.hasCommand', { args: [{ id: id.trim() }] }).then((result) =>
				result !== null && typeof result === 'object' && result.ok === true
					&& result.value !== null && typeof result.value === 'object' && result.value.exists === true)
		},
	}
	window.__DSH_IDE__ = Object.freeze(face)
}
