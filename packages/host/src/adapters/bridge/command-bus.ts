/**
 * W4.1 Bridge adapter — 通用命令总线 host 半（zod 实取 + 信封校验 + HTTP 路由）。
 *
 * 内核侧（9 码闭集 / busError / busSuccess / createCommandBus 调度）在
 * kernel/bridge/bus.ts。这里只做：importHostPackage 实取 zod schema、
 * validateClientRequest/validateServerResponse、serverResponse、
 * createCommandBusCore、createCommandBusRouteHandlers（HTTP 鉴权/413/415/200）。
 */
import { importHostPackage } from '../../shared/host-package.ts'
import { trace } from '../../shared/trace.ts'
import {
	BUS_ERROR_CODES,
	DSH_IDE_BUS_CAPABILITY,
	busError,
	busSuccess,
	classifyInboxError,
	createCommandBus,
	makeErrorResult,
	makeSuccessResult,
} from '../../kernel/bridge/bus.ts'

export {
	BUS_ERROR_CODES,
	DSH_IDE_BUS_CAPABILITY,
	busError,
	busSuccess,
	classifyInboxError,
	createCommandBus,
	makeErrorResult,
	makeSuccessResult,
}

export const MAX_CONTROL_JSON_BODY_BYTES = 4 * 1024 * 1024

const SCHEMA_MODULE = '@deepseek-ai/dsh-client-connection'
let schemaPromise: Promise<Record<string, any>> | undefined

/** Load the six DSH rpc-schema exports once (Q44 direct import, no mirror). */
export function loadBusRpcSchema() {
	if (schemaPromise === undefined) {
		schemaPromise = importHostPackage(SCHEMA_MODULE).then((mod) => {
			for (const name of ['clientRequestSchema', 'serverResponseSchema', 'rpcErrorSchema', 'rpcIdSchema', 'rpcResultSchema', 'rpcMessageSchema']) {
				if (typeof (mod as any)[name] === 'undefined') {
					throw /* plain-error: local invariant message text preserved (H21) */ new Error(`dsh-ide command-bus: ${SCHEMA_MODULE} missing export ${name}`)
				}
			}
			return mod as Record<string, any>
		})
		schemaPromise.catch(() => { schemaPromise = undefined })
	}
	return schemaPromise
}

/** zod issues -> plain JSON-safe issue summaries (never leak zod objects). */
function issueSummary(issues: unknown): Array<Record<string, unknown>> {
	if (!Array.isArray(issues)) return []
	return issues.slice(0, 10).map((item: any) => ({
		...(typeof item?.path !== 'undefined' ? { path: item.path } : {}),
		...(typeof item?.message === 'string' ? { message: item.message } : {}),
		...(typeof item?.code === 'string' ? { code: item.code } : {}),
	}))
}

/** `clientRequestSchema.safeParse` — the ONE authoritative envelope validation. */
export async function validateClientRequest(value: unknown) {
	const mod = await loadBusRpcSchema()
	const parsed = mod.clientRequestSchema.safeParse(value)
	if (parsed.success === true) return { ok: true as const, value: parsed.data }
	return { ok: false as const, issues: issueSummary(parsed.error?.issues) }
}

export async function validateServerResponse(value: unknown) {
	const mod = await loadBusRpcSchema()
	const parsed = mod.serverResponseSchema.safeParse(value)
	if (parsed.success === true) return { ok: true as const, value: parsed.data }
	return { ok: false as const, issues: issueSummary(parsed.error?.issues) }
}

/** Build a server-response envelope for one rpcId. */
export function serverResponse(rpcId: string, result: any) {
	return { type: 'server-response', rpcId, result }
}

/**
 * Envelope-level core used by offline probes (no HTTP / inbox): validates a
 * clientRequestSchema envelope, runs `execute(method, payload)`, returns a
 * serverResponseSchema envelope. The production route delegates to the same
 * validation + result shapes.
 */
export function createCommandBusCore(options: { execute: (method: string, payload: unknown) => unknown | Promise<unknown> }) {
	return {
		async handleRequest(value: unknown) {
			const checked = await validateClientRequest(value)
			if (checked.ok !== true) {
				const rpcId = value !== null && typeof value === 'object' && typeof (value as any).rpcId === 'string' ? (value as any).rpcId : ''
				return serverResponse(rpcId, busError('invalid-envelope', 'request is not a clientRequestSchema envelope', { phase: 'validate', issues: checked.issues }))
			}
			const env = checked.value as { rpcId: string, method: string, payload: unknown }
			try {
				const valueOut = await options.execute(env.method, env.payload)
				return serverResponse(env.rpcId, busSuccess(valueOut === undefined ? null : valueOut))
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error)
				return serverResponse(env.rpcId, busError('handler-threw', message, { phase: 'execute', commandId: env.method }))
			}
		},
	}
}

function sendJson(res: any, status: number, body: unknown) {
	if (res.headersSent || res.writableEnded) return
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
	})
	res.end(JSON.stringify(body))
}

async function readBoundedBody(req: any, maxBytes: number) {
	const chunks: Buffer[] = []
	let size = 0
	for await (const chunk of req) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
		size += buf.byteLength
		if (size > maxBytes) {
			req.resume()
			return null
		}
		chunks.push(buf)
	}
	return Buffer.concat(chunks, size)
}

async function readJsonText(req: any, res: any, options: { maxBytes?: number } = {}) {
	const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
	if (essence !== 'application/json') {
		sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
		return undefined
	}
	const text = await readBoundedBody(req, options.maxBytes ?? MAX_CONTROL_JSON_BODY_BYTES)
	if (text === null) {
		sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
		return undefined
	}
	return text.toString('utf8')
}

/**
 * `/dsh-ide/ide/bus` route handler (registered by adapters/dsh-channel/session.ts).
 * HTTP status: 200 for a well-formed envelope whether result.ok true|false
 * (the result arm carries the error code); auth/415/413 as other routes.
 */
function deliveryFromInbox(inbox: any, isSurfaceClosed?: () => boolean) {
	return {
		isSurfaceClosed: () => (typeof isSurfaceClosed === 'function' ? isSurfaceClosed() === true : false),
		pollerSnapshot: () => (typeof inbox?.snapshot === 'function' ? inbox.snapshot() : null),
		ask: (capability: string, args: unknown, opts: { timeoutMs: number }) => inbox.ask(capability, args, opts) as Promise<unknown>,
	}
}

export function createCommandBusRouteHandlers(deps: { admitsLaunch: Function, inbox: any, getIdeSurfaceClosed?: () => boolean }) {
	const bus = createCommandBus({ deliver: deliveryFromInbox(deps.inbox, deps.getIdeSurfaceClosed) })

	function handleBus(req: any, res: any, peer?: any) {
		if (!deps.admitsLaunch(req, peer)) {
			sendJson(res, 401, { ok: false, error: 'unauthorized' })
			return
		}
		if ((req.method ?? 'GET') !== 'POST') {
			sendJson(res, 405, { ok: false, error: 'POST only' })
			return
		}
		Promise.resolve(readJsonText(req, res, { maxBytes: MAX_CONTROL_JSON_BODY_BYTES })).then(async (text) => {
			if (text === undefined) return
			let body: unknown
			try { body = JSON.parse(text.length > 0 ? text : 'null') } catch {
				sendJson(res, 400, { code: 'bad-request', message: 'request body must be JSON' })
				return
			}
			const checked = await validateClientRequest(body)
			if (checked.ok !== true) {
				const rpcId = body !== null && typeof body === 'object' && typeof (body as any).rpcId === 'string' ? (body as any).rpcId : ''
				sendJson(res, 200, serverResponse(rpcId, busError('invalid-envelope', 'request is not a clientRequestSchema envelope', { phase: 'validate', issues: checked.issues })))
				return
			}
			const response = await bus.dispatch(checked.value)
			sendJson(res, 200, response)
		}).catch((error: unknown) => {
			trace(`command-bus route failed: ${error}`)
			if (!res.headersSent) sendJson(res, 500, { ok: false, error: String((error as any)?.message ?? error) })
		})
	}

	return { handleBus, bus }
}

/**
 * W4.1 Bridge adapter factory — the object the composition root hands to the
 * DSH channel adapter (route registration for /dsh-ide/ide/bus).
 */
export function createBridgeAdapter(deps: { broker: any; isSurfaceClosed?: () => boolean }) {
	return {
		commandBusRouteHandlers(admitsLaunch: Function) {
			return createCommandBusRouteHandlers({ admitsLaunch, inbox: deps.broker, getIdeSurfaceClosed: deps.isSurfaceClosed })
		},
		validateClientRequest,
		validateServerResponse,
		serverResponse,
		createCommandBusCore,
		loadBusRpcSchema,
	}
}
