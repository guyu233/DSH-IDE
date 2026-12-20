/**
 * W3 桥总线 · host 侧 command-bus core: zod envelope validation (real
 * importHostPackage schema, no mirror), success/error envelopes, dispatch
 * through the existing inbox, duplicates / concurrency / timeout / unavailable.
 */
import assert from 'node:assert/strict'
import {
	BUS_ERROR_CODES,
	busError,
	busSuccess,
	classifyInboxError,
	createCommandBus,
	createCommandBusCore,
	loadBusRpcSchema,
	makeErrorResult,
	makeSuccessResult,
	serverResponse,
	validateClientRequest,
	validateServerResponse,
} from '../src/adapters/bridge/command-bus.ts'
import { createInbox } from '../src/kernel/capability/inbox.ts'

/** Build the W4.1 CapabilityDeliveryPort from a real inbox (legacy inbox shape removed by H5). */
const delivery = (inbox, isSurfaceClosed) => ({
	isSurfaceClosed: () => (typeof isSurfaceClosed === 'function' ? isSurfaceClosed() === true : false),
	pollerSnapshot: () => inbox.snapshot(),
	ask: (capability, args, opts) => inbox.ask(capability, args, opts),
})

const validRequest = (rpcId, method = 'dsh.ide.getEditorContext', args = []) => ({
	type: 'client-request', rpcId, method, payload: { args },
})

async function main() {
	// 1. The ONE zod schema source: importHostPackage('@deepseek-ai/dsh-client-connection').
	const schema = await loadBusRpcSchema()
	for (const name of ['clientRequestSchema', 'serverResponseSchema', 'rpcErrorSchema', 'rpcIdSchema', 'rpcResultSchema', 'rpcMessageSchema']) {
		assert.notEqual(schema[name], undefined, `real DSH rpc-schema export present: ${name}`)
	}
	const okEnvelope = await validateClientRequest(validRequest('rpc-1'))
	assert.equal(okEnvelope.ok, true, 'clientRequestSchema accepts a well-formed request')
	const badEnvelope = await validateClientRequest({ type: 'client-request', method: 'x' })
	assert.equal(badEnvelope.ok, false, 'clientRequestSchema rejects a missing rpcId')
	assert.ok(Array.isArray(badEnvelope.issues) && badEnvelope.issues.length > 0, 'invalid-envelope carries issues[]')
	const goodResponse = serverResponse('rpc-1', makeSuccessResult({ a: 1 }))
	assert.equal((await validateServerResponse(goodResponse)).ok, true, 'serverResponseSchema accepts our serverResponse envelope')
	assert.equal((await validateServerResponse({ type: 'server-response', rpcId: 'r', result: { ok: false, error: { code: 'timeout' } } })).ok, false, 'serverResponseSchema rejects a malformed error (missing message/details)')

	// 2. Frozen top-level code set is a closed set of nine.
	assert.deepEqual([...BUS_ERROR_CODES].sort(), ['cancelled', 'degraded', 'handler-threw', 'internal', 'invalid-envelope', 'invalid-payload', 'surface-unavailable', 'timeout', 'unknown-command'])
	const e = makeErrorResult('timeout', 'slow', { phase: 'wait', retryable: true, commandId: 'x' })
	assert.deepEqual(Object.keys(e.error).sort(), ['code', 'details', 'message'])
	for (const field of ['phase', 'retryable', 'commandId']) assert.ok(field in e.error.details, `details.${field} always present`)
	assert.deepEqual(makeSuccessResult(7), { ok: true, value: 7 })
	assert.equal(typeof busError, 'function')
	assert.deepEqual(busSuccess(null), { ok: true, value: null })

	// 3. Envelope-level core: success + invalid-envelope + handler-threw.
	const core = createCommandBusCore({ execute: async (method, payload) => ({ echo: method, payload }) })
	const coreOk = await core.handleRequest(validRequest('rpc-core-1', 'dsh.ide.getEditorContext', []))
	assert.equal(coreOk.type, 'server-response')
	assert.equal(coreOk.rpcId, 'rpc-core-1')
	assert.deepEqual(coreOk.result, { ok: true, value: { echo: 'dsh.ide.getEditorContext', payload: { args: [] } } })
	const coreBad = await core.handleRequest({ type: 'client-request', rpcId: 'rpc-core-2' })
	assert.equal(coreBad.result.ok, false)
	assert.equal(coreBad.result.error.code, 'invalid-envelope')
	assert.equal(coreBad.result.error.details.phase, 'validate')
	assert.ok(Array.isArray(coreBad.result.error.details.issues))
	const coreThrow = createCommandBusCore({ execute: async () => { throw new Error('boom') } })
	const coreThrowRes = await coreThrow.handleRequest(validRequest('rpc-core-3'))
	assert.equal(coreThrowRes.result.ok, false)
	assert.equal(coreThrowRes.result.error.code, 'handler-threw')
	assert.equal(coreThrowRes.result.error.details.commandId, 'dsh.ide.getEditorContext')

	// 4. Dispatch through the existing inbox: success + envelope echoed by rpcId.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox), timeoutMs: 2_000 })
		const takePromise = inbox.take(200)
		const pending = bus.dispatch(validRequest('rpc-ok-1', 'dsh.ide.getEditorContext', [{ a: 1 }]))
		const job = await takePromise
		assert.ok(job, 'bus dispatch enqueues one inbox job')
		assert.equal(job.capability, 'ide.bus')
		assert.deepEqual(job.args, { rpcId: 'rpc-ok-1', method: 'dsh.ide.getEditorContext', payload: { args: [{ a: 1 }] } })
		inbox.complete({ id: job.id, ok: true, value: { ok: true, value: { status: 'ok' } } })
		const res = await pending
		assert.equal(res.type, 'server-response')
		assert.equal(res.rpcId, 'rpc-ok-1')
		assert.deepEqual(res.result, { ok: true, value: { status: 'ok' } })
		inbox.dispose()
	}

	// 5. A workbench-side error result passes through untouched (unknown-command etc.).
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox), timeoutMs: 2_000 })
		const takePromise = inbox.take(200)
		const pending = bus.dispatch(validRequest('rpc-unk-1', 'no.such.command', []))
		const job = await takePromise
		inbox.complete({ id: job.id, ok: true, value: { ok: false, error: { code: 'unknown-command', message: 'command not found: no.such.command', details: { phase: 'dispatch', retryable: false, commandId: 'no.such.command' } } } })
		const res = await pending
		assert.equal(res.result.ok, false)
		assert.equal(res.result.error.code, 'unknown-command')
		inbox.dispose()
	}

	// 6. timeout: the inbox ask rejects 'did not answer' -> top-level timeout with phase wait.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox), timeoutMs: 80 })
		const takePromise = inbox.take(200)
		const pending = bus.dispatch(validRequest('rpc-to-1'))
		const job = await takePromise
		assert.ok(job, 'job taken so it is not the no-taker path')
		const res = await pending
		assert.equal(res.result.ok, false)
		assert.equal(res.result.error.code, 'timeout')
		assert.equal(res.result.error.details.phase, 'wait')
		assert.equal(res.result.error.details.retryable, true)
		inbox.dispose()
	}

	// 7. surface-unavailable: no poller -> immediate structured error, never queues/pretends.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox), timeoutMs: 2_000 })
		const res = await bus.dispatch(validRequest('rpc-unavail-1'))
		assert.equal(res.result.ok, false)
		assert.equal(res.result.error.code, 'surface-unavailable')
		assert.equal(inbox.snapshot().pending, 0, 'no queued ask is left behind')
		inbox.dispose()
	}

	// 7b. surface-closed gate: a closed editor window answers surface-unavailable at once.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox, () => true), timeoutMs: 2_000 })
		const before = Date.now()
		const res = await bus.dispatch(validRequest('rpc-closed-1'))
		assert.equal(res.result.ok, false)
		assert.equal(res.result.error.code, 'surface-unavailable')
		assert.equal(res.result.error.details.commandId, 'dsh.ide.getEditorContext')
		assert.ok(Date.now() - before < 500, 'surface-closed gate is immediate (no queue, no wait)')
		assert.equal(inbox.snapshot().pending, 0)
		inbox.dispose()
	}

	// 8. cancelled classification + disposed classification.
	assert.equal(classifyInboxError(new Error('IDE capability ide.bus was cancelled')), 'cancelled')
	assert.equal(classifyInboxError(new Error('dsh-ide inbox is disposed')), 'surface-unavailable')
	assert.equal(classifyInboxError(new Error('dsh-ide inbox queue is full (256/256); IDE is not draining requests')), 'degraded')
	assert.equal(classifyInboxError(new Error('something else')), 'internal')

	// 9. concurrent requests: responses match by rpcId, order does not matter.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox), timeoutMs: 2_000 })
		const t1 = inbox.take(200)
		const p1 = bus.dispatch(validRequest('rpc-a', 'cmd.a', []))
		const t2 = inbox.take(200)
		const p2 = bus.dispatch(validRequest('rpc-b', 'cmd.b', []))
		const j1 = await t1
		const j2 = await t2
		assert.equal(j1.args.rpcId, 'rpc-a')
		assert.equal(j2.args.rpcId, 'rpc-b')
		inbox.complete({ id: j2.id, ok: true, value: { ok: true, value: 'B' } })
		inbox.complete({ id: j1.id, ok: true, value: { ok: true, value: 'A' } })
		const r1 = await p1, r2 = await p2
		assert.equal(r1.rpcId, 'rpc-a'); assert.equal(r1.result.value, 'A')
		assert.equal(r2.rpcId, 'rpc-b'); assert.equal(r2.result.value, 'B')
		inbox.dispose()
	}

	// 10. same rpcId re-request: answered from the table, one execution only.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 10 })
		const bus = createCommandBus({ deliver: delivery(inbox), timeoutMs: 2_000 })
		const takePromise = inbox.take(200)
		const p1 = bus.dispatch(validRequest('rpc-dup'))
		const p2 = bus.dispatch(validRequest('rpc-dup'))
		const job = await takePromise
		assert.ok(job, 'one job for the duplicate pair')
		const other = await inbox.take(30)
		assert.equal(other, null, 'duplicate rpcId does not enqueue a second job')
		inbox.complete({ id: job.id, ok: true, value: { ok: true, value: 1 } })
		const [r1, r2] = await Promise.all([p1, p2])
		assert.deepEqual(r1, r2)
		assert.equal(r1.rpcId, 'rpc-dup')
		inbox.dispose()
	}

	console.log('OK command bus: zod envelope / errors / timeout / surface-unavailable / concurrency / rpcId duplicate')
}

await main()
