#!/usr/bin/env node
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { Config } from '../../../../dsh-ide-plugin/config.mjs'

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
function validate(value) {
	try {
		const output = Config({ appDir: value })
		return { outcome: 'accepted', appDir: output.appDir, same: output.appDir === value }
	} catch (error) {
		return { outcome: 'rejected', message: String(error?.message ?? error) }
	}
}

await run("IA-44 appDir ''", 'z.string 接受空串，原样返回', async () => {
	const actual = validate('')
	assert.deepEqual(actual, { outcome: 'accepted', appDir: '', same: true })
	return JSON.stringify(actual)
})

await run('IA-45 appDir 10k 字符', 'z.string 无长度上限，10k 字符串原样返回', async () => {
	const value = 'a'.repeat(10_000)
	const actual = validate(value)
	assert.equal(actual.outcome, 'accepted')
	assert.equal(actual.appDir.length, 10_000)
	return `accepted; length=${actual.appDir.length}`
})

await run('IA-46 appDir 数字 123', '非字符串被 schema 拒绝', async () => {
	const actual = validate(123)
	assert.equal(actual.outcome, 'rejected')
	assert.match(actual.message, /expected string/)
	return JSON.stringify(actual)
})

await run("IA-47 appDir Unicode/emoji/组合字符", '合法 Unicode 字符串原样返回', async () => {
	const value = 'D:/应用😀/café\u0301'
	const actual = validate(value)
	assert.deepEqual(actual, { outcome: 'accepted', appDir: value, same: true })
	return JSON.stringify(actual)
})

await run('IA-48 appDir 含 NUL 字符', 'schema 只校验 string；NUL 会被接受（记录边界事实）', async () => {
	const value = 'D:/app\u0000evil'
	const actual = validate(value)
	assert.equal(actual.outcome, 'accepted')
	assert.equal(actual.appDir.includes('\u0000'), true)
	return `accepted; hasNul=true; length=${actual.appDir.length}`
})

await run("IA-49 appDir 路径穿越 '..\\\\..'", 'schema 不解释路径语义，仅校验 string，原样返回', async () => {
	const value = 'D:/safe/../../outside'
	const actual = validate(value)
	assert.deepEqual(actual, { outcome: 'accepted', appDir: value, same: true })
	return JSON.stringify(actual)
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
