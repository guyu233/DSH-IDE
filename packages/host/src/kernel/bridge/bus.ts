/**
 * W4.1 M5 — 桥命令注册表内核（W3 冻结：9 码闭集 / busError / busSuccess / createCommandBus 调度）。
 *
 * 纯：只用注入的 CapabilityDeliveryPort。zod 实取 / HTTP 路由在 adapters/bridge/command-bus.ts。
 */
import type { CapabilityDeliveryPort } from '../ports.ts'
import { classifyInboxError } from '../capability/policy.ts'

export const DSH_IDE_BUS_CAPABILITY = 'ide.bus'

export const BUS_ERROR_CODES = [
	'invalid-envelope',
	'unknown-command',
	'invalid-payload',
	'handler-threw',
	'timeout',
	'cancelled',
	'surface-unavailable',
	'degraded',
	'internal',
] as const

export type BusErrorCode = (typeof BUS_ERROR_CODES)[number]

/** Build one error result value (rpcResultSchema failure arm). */
export function busError(code: BusErrorCode, message: string, details: Record<string, unknown> = {}) {
	return {
		ok: false as const,
		error: {
			code,
			message,
			details: {
				phase: 'dispatch', retryable: false, commandId: null,
				...details,
			},
		},
	}
}

export function busSuccess(value: unknown) {
	return { ok: true as const, value }
}

/** Public alias names fixed by 08 §2.2 (host self-test / probe core). */
export const makeErrorResult = busError
export const makeSuccessResult = busSuccess

export interface CommandBusDeps {
	/** W4.1 port shape only (legacy inbox shape removed per H5), */
	deliver: CapabilityDeliveryPort
	timeoutMs?: number
}

/**
 * Host-side dispatcher: validated clientRequest → inbox job (capability `ide.bus`)
 * → workbench result → serverResponse envelope.
 * - same rpcId re-request is answered from the in-flight/settled table (no re-execute).
 * - no poller -> surface-unavailable immediately (never queues/pretends).
 */
export interface ServerResponseEnvelope { type: 'server-response'; rpcId: string; result: unknown }

export function createCommandBus(options: CommandBusDeps) {
	const timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 15_000
	const deliver: CapabilityDeliveryPort = options.deliver
	const seen = new Map<string, Promise<ServerResponseEnvelope>>()
	const recentOrder: string[] = []
	const MAX_SEEN = 64

	function remember(rpcId: string, promise: Promise<ServerResponseEnvelope>) {
		seen.set(rpcId, promise)
		recentOrder.push(rpcId)
		while (recentOrder.length > MAX_SEEN) {
			const oldest = recentOrder.shift()
			if (oldest !== undefined) seen.delete(oldest)
		}
	}

	async function dispatch(envelope: { rpcId: string, method: string, payload: unknown }): Promise<ServerResponseEnvelope> {
		const rpcId = envelope.rpcId
		const existing = seen.get(rpcId)
		if (existing !== undefined) return existing
		const promise = (async () => {
			try {
				if (deliver.isSurfaceClosed() === true) {
					return { type: 'server-response' as const, rpcId, result: busError('surface-unavailable', 'editor surface is closed', { phase: 'dispatch', retryable: false, commandId: envelope.method }) }
				}
				const snap = deliver.pollerSnapshot()
				if (snap && snap.pollers === 0 && snap.live !== true) {
					return { type: 'server-response' as const, rpcId, result: busError('surface-unavailable', 'no editor peer is polling', { phase: 'dispatch', retryable: false, commandId: envelope.method }) }
				}
				const value = await deliver.ask(DSH_IDE_BUS_CAPABILITY, { rpcId, method: envelope.method, payload: envelope.payload }, { timeoutMs })
				const candidate = value as { ok?: unknown } | null
				const result = candidate !== null && typeof candidate === 'object' && typeof candidate.ok === 'boolean'
					? value
					: busError('internal', 'workbench returned a malformed bus result', { phase: 'settle' })
				return { type: 'server-response' as const, rpcId, result }
			} catch (error) {
				const code = classifyInboxError(error)
				const message = error instanceof Error ? error.message : String(error)
				return { type: 'server-response' as const, rpcId, result: busError(code, message, { phase: code === 'timeout' || code === 'cancelled' ? 'wait' : 'dispatch', retryable: code === 'timeout', commandId: envelope.method }) }
			}
		})()
		remember(rpcId, promise)
		return promise
	}

	return { dispatch }
}

export { classifyInboxError }
