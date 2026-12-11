#!/usr/bin/env node
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { installIdeAutoContext } from '../../../../dsh-ide-plugin/agent/auto-context.mjs'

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
function fakeCtx(withSystemPrompt = true) {
	const hooks = {}
	let prompt
	return {
		hooks,
		getPrompt: () => prompt,
		inject(scopes, cb) {
			const own = {
				effect: fn => fn(),
				on: (event, listener) => {
					hooks[event] = listener
					return () => { delete hooks[event] }
				},
			}
			cb(own)
			if (!withSystemPrompt) return
			if (scopes.includes('systemPrompt')) {
				prompt = {
					context(desc) {
						return desc
					},
				}
			}
		},
	}
}
async function pathCase(argumentsValue, { ideLive = false, withSystemPrompt = true } = {}) {
	const calls = []
	const inbox = {
		ask: async (capability, args) => {
			calls.push({ capability, args })
			return { ok: true }
		},
		subscribePresence: listener => {
			listener(ideLive)
			return () => {}
		},
		subscribeNotify: () => () => {},
	}
	const ctx = fakeCtx(withSystemPrompt)
	const dispose = installIdeAutoContext(ctx, inbox, () => {})
	const decision = await ctx.hooks['tools/post-execute'](
		{ name: 'write', arguments: argumentsValue },
		{ isError: false, content: [] },
		async () => ({ kind: 'accept', content: [] }),
	)
	await new Promise(resolve => setImmediate(resolve))
	dispose()
	const formatCalls = calls.filter(call => call.capability === 'ide.format')
	const diagnosticsCalls = calls.filter(call => call.capability === 'ide.diagnostics')
	return { decisionKind: decision.kind, formatCalls, diagnosticsCalls }
}

await run('IA-37 pathFromToolArgs 畸形 JSON "{"', '畸形 JSON 被吞，跳过 format；decision 仍 accept', async () => {
	const actual = await pathCase('{')
	assert.equal(actual.decisionKind, 'accept')
	assert.equal(actual.formatCalls.length, 0)
	return `decision=${actual.decisionKind}; formatCalls=${actual.formatCalls.length}`
})

await run('IA-38 pathFromToolArgs 非对象 "123"', 'JSON 数字被忽略，跳过 format', async () => {
	const actual = await pathCase('123')
	assert.equal(actual.formatCalls.length, 0)
	return `formatCalls=${actual.formatCalls.length}`
})

await run("IA-39 pathFromToolArgs {path:''}", '空 path 被忽略，跳过 format', async () => {
	const actual = await pathCase({ path: '' })
	assert.equal(actual.formatCalls.length, 0)
	return `formatCalls=${actual.formatCalls.length}`
})

await run("IA-40 pathFromToolArgs {path:'   '}", '全空白 path 被 trim 忽略，跳过 format', async () => {
	const actual = await pathCase({ path: '   ' })
	assert.equal(actual.formatCalls.length, 0)
	return `formatCalls=${actual.formatCalls.length}`
})

await run('IA-41 pathFromToolArgs {path:123}', '非字符串 path 被忽略，跳过 format', async () => {
	const actual = await pathCase({ path: 123 })
	assert.equal(actual.formatCalls.length, 0)
	return `formatCalls=${actual.formatCalls.length}`
})

await run("IA-42 pathFromToolArgs {file_path:'a'}", 'file_path 别名被识别：ideLive 时两次写后 ask 均携带 path=a', async () => {
	const actual = await pathCase({ file_path: 'a' }, { ideLive: true, withSystemPrompt: false })
	assert.equal(actual.formatCalls.length, 1)
	assert.deepEqual(actual.formatCalls[0].args, { path: 'a' })
	return `format=${JSON.stringify(actual.formatCalls[0].args)}; diagnostics=${JSON.stringify(actual.diagnosticsCalls[0]?.args)}`
})

await run("IA-43 pathFromToolArgs {filePath:'b'}", 'filePath 别名被识别：ideLive 时两次写后 ask 均携带 path=b', async () => {
	const actual = await pathCase({ filePath: 'b' }, { ideLive: true, withSystemPrompt: false })
	assert.equal(actual.formatCalls.length, 1)
	assert.deepEqual(actual.formatCalls[0].args, { path: 'b' })
	return `format=${JSON.stringify(actual.formatCalls[0].args)}; diagnostics=${JSON.stringify(actual.diagnosticsCalls[0]?.args)}`
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
