#!/usr/bin/env node
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'

const results = []
const now = () => Number(performance.now().toFixed(3))
async function run(name, expected, fn) {
	const t0 = now()
	try {
		const actual = await fn()
		results.push({ case: name, expected, actual, verdict: '符合契约', ms: now() - t0 })
	} catch (error) {
		results.push({ case: name, expected, actual: `${error.name}: ${error.message}`, verdict: '违反契约', ms: now() - t0 })
	}
}

await run('IA-59 ask signal aborted between enqueue and complete', 'abort 事件清理 pending/waiter，后续 complete 返回 unknown/expired', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	const controller = new AbortController()
	const askPromise = inbox.ask('ide.case', {}, { signal: controller.signal, timeoutMs: 5000 })
	const job = await inbox.take(1000)
	assert.ok(job)
	controller.abort()
	let rejection
	try {
		await askPromise
		rejection = 'resolved'
	} catch (error) {
		rejection = `rejected:${error.message}`
	}
	const complete = inbox.complete({ id: job.id, ok: true, value: 1 })
	assert.match(rejection, /cancelled/)
	assert.deepEqual(complete, { ok: false, error: 'unknown or expired job id' })
	const snap = inbox.snapshot()
	inbox.dispose()
	return `ask=${rejection}; complete=${JSON.stringify(complete)}; snapshot=${JSON.stringify(snap)}`
})

await run('IA-60 notify listener throw', '单个 listener 抛错被隔离，notify 仍返回 ok:true，其他 listener 被调用', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000 })
	let called = false
	inbox.subscribeNotify(() => { throw new Error('bad listener') })
	inbox.subscribeNotify(() => { called = true })
	const actual = inbox.notify({ kind: 'ide.context.dirty' })
	assert.deepEqual(actual, { ok: true })
	assert.equal(called, true)
	inbox.dispose()
	return `notify=${JSON.stringify(actual)}; secondListenerCalled=${called}`
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
