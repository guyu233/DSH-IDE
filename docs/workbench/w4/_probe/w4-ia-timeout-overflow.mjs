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
function rejected(promise) {
	return promise.then(value => `resolved:${JSON.stringify(value)}`, error => `rejected:${error.message}`)
}

await run('IA-58 ask(int32 溢出 timeout)', '超 2^31-1 的 timeout 不应 silent clamp 到 1ms；应显式拒绝或使用安全上限', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000, noTakerGraceMs: 2000 })
	inbox.take(1000)
	const actual = await rejected(inbox.ask('ide.case', {}, { timeoutMs: 2 ** 31 }))
	inbox.dispose()
	if (/within 1ms/.test(actual)) {
		assert.fail(`Node clamped overflow to 1ms: ${actual}`)
	}
	return actual
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
