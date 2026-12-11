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
async function rejected(promise) {
	try {
		const value = await promise
		return `resolved:${JSON.stringify(value)}`
	} catch (error) {
		return `rejected:${error.message}`
	}
}
const acAborted = () => {
	const ac = new AbortController()
	ac.abort()
	return ac.signal
}
const settled = () => new Promise(resolve => setImmediate(resolve))

await run('IA-01 ask timeoutMs=0 + poller', 'setTimeout 立即（约 0ms）超时，拒绝消息含 within 0ms', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	inbox.take(1000)
	const actual = await rejected(inbox.ask('ide.case', {}, { timeoutMs: 0 }))
	assert.match(actual, /within 0ms/)
	inbox.dispose()
	return actual
})

await run('IA-02 ask timeoutMs=-1', '负 timeout 无有效边界校验（实测记录 timer 行为）', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	inbox.take(1000)
	const actual = await rejected(inbox.ask('ide.case', {}, { timeoutMs: -1 }))
	inbox.dispose()
	return actual
})

await run('IA-03 ask timeoutMs=NaN', '非有限 timeout 不应导致长挂/不可预测 timer', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	inbox.take(1000)
	const outcome = await Promise.race([
		Promise.resolve(inbox.ask('ide.case', {}, { timeoutMs: NaN })).then(rejected),
		new Promise(resolve => setTimeout(() => resolve('still-pending-after-250ms'), 250)),
	])
	const snap = inbox.snapshot()
	inbox.dispose()
	if (outcome === 'still-pending-after-250ms') {
		assert.fail(`unbounded pending; snapshot=${JSON.stringify(snap)}`)
	}
	return outcome
})

await run('IA-04 ask timeoutMs=Infinity', '非有限 timeout 不应导致长挂/不可预测 timer', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	inbox.take(1000)
	const outcome = await Promise.race([
		Promise.resolve(inbox.ask('ide.case', {}, { timeoutMs: Infinity })).then(rejected),
		new Promise(resolve => setTimeout(() => resolve('still-pending-after-250ms'), 250)),
	])
	const snap = inbox.snapshot()
	inbox.dispose()
	if (outcome === 'still-pending-after-250ms') {
		assert.fail(`unbounded pending; snapshot=${JSON.stringify(snap)}`)
	}
	return outcome
})

await run('IA-05 ask timeoutMs="10"', '非 number 应回退默认 askTimeoutMs', async () => {
	const inbox = createInbox({ askTimeoutMs: 1, noTakerGraceMs: 2000 })
	inbox.take(1000)
	const actual = await rejected(inbox.ask('ide.case', {}, { timeoutMs: '10' }))
	assert.match(actual, /within 1ms/)
	inbox.dispose()
	return actual
})

await run('IA-06 ask signal already aborted', '立即 rejected，错误含 cancelled，不产生 pending job', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	const actual = await rejected(inbox.ask('ide.case', {}, { signal: acAborted(), timeoutMs: 5000 }))
	assert.match(actual, /cancelled/)
	assert.equal(inbox.snapshot().pending, 0)
	inbox.dispose()
	return `${actual}; snapshot.pending=0`
})

for (const [label, value] of [["''", ''], ['123', 123], ['null', null]]) {
	await run(`IA-07 ask capability=${label}`, '非字符串/空字符串 capability 立即 rejected，错误含 capability name is required', async () => {
		const inbox = createInbox({ askTimeoutMs: 5000 })
		const actual = await rejected(inbox.ask(value, {}, { timeoutMs: 5000 }))
		assert.match(actual, /capability name is required/)
		inbox.dispose()
		return actual
	})
}

await run('IA-10 complete unknown id', '返回 {ok:false,error:"unknown or expired job id"}', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000 })
	const actual = inbox.complete({ id: 'does-not-exist', ok: true, value: 1 })
	assert.deepEqual(actual, { ok: false, error: 'unknown or expired job id' })
	inbox.dispose()
	return JSON.stringify(actual)
})

await run('IA-11 complete ok:false 无 error', 'waiter 被拒绝，默认错误含 capability id，不抛同步异常', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	const askPromise = inbox.ask('ide.case', {}, { timeoutMs: 5000 })
	const job = await inbox.take(1000)
	assert.ok(job)
	const outcome = inbox.complete({ id: job.id, ok: false })
	assert.deepEqual(outcome, { ok: true })
	const rejection = await rejected(askPromise)
	assert.match(rejection, new RegExp(`IDE capability failed for ${job.id}`))
	inbox.dispose()
	return `complete=${JSON.stringify(outcome)}; ask=${rejection}`
})

for (const [label, body] of [["{kind:''}", { kind: '' }], ['null', null], ['array', [{ kind: 'x' }]]]) {
	await run(`IA-12 notify body=${label}`, '非法 body 返回 {ok:false,error:"kind is required"}，且不触发 listener', async () => {
		const inbox = createInbox({ askTimeoutMs: 5000 })
		let called = 0
		inbox.subscribeNotify(() => { called += 1 })
		const actual = inbox.notify(body)
		assert.deepEqual(actual, { ok: false, error: 'kind is required' })
		assert.equal(called, 0)
		inbox.dispose()
		return `${JSON.stringify(actual)}; listenerCalls=${called}`
	})
}

await run('IA-15 take timeoutMs=0', '立即返回 null，无残留 poller', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000 })
	const t0 = now()
	const actual = await inbox.take(0)
	assert.equal(actual, null)
	assert.equal(inbox.snapshot().pollers, 0)
	inbox.dispose()
	return `value=null; pollers=0; observedMs=${now() - t0}`
})

await run('IA-16 take timeoutMs=-1', '非法负数 timeout 不应保留 poller 长挂', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000 })
	const outcome = await Promise.race([
		inbox.take(-1).then(value => `value=${JSON.stringify(value)}; pollers=${inbox.snapshot().pollers}`),
		new Promise(resolve => setTimeout(() => resolve(`still-pending-after-250ms; pollers=${inbox.snapshot().pollers}`), 250)),
	])
	inbox.dispose()
	if (outcome.includes('still-pending-after-250ms')) assert.fail(outcome)
	return outcome
})

await run('IA-17 take timeoutMs=Number.MAX_SAFE_INTEGER', '超大正整数不应产生同步异常；用 dispose 验证可清理 poller', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000 })
	const p = inbox.take(Number.MAX_SAFE_INTEGER)
	const before = inbox.snapshot().pollers
	inbox.dispose()
	const value = await p
	assert.equal(before, 1)
	assert.equal(value, null)
	assert.equal(inbox.snapshot().pollers, 0)
	return `before.pollers=1; afterDispose.value=null; after.pollers=0`
})

await settled()
console.log(JSON.stringify(results, null, 2))
