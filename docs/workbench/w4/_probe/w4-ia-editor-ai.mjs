#!/usr/bin/env node
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import { normalizeEditorAiSlot, readEditorAiState, writeEditorAiState } from '../../../../dsh-ide-plugin/peer/editor-ai-store.mjs'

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
function caseEnv(name) {
	const root = process.env.DSH_HOME ?? join(process.env.TEMP ?? '.', 'w4-ia-editor-ai')
	const home = join(root, name)
	fs.mkdirSync(home, { recursive: true })
	return { ...process.env, DSH_HOME: home }
}
const j = value => JSON.stringify(value)

await run('IA-26 provider 空串', 'normalizeEditorAiSlot 返回 null', async () => {
	const actual = normalizeEditorAiSlot({ provider: '', model: 'm' })
	assert.equal(actual, null)
	return j(actual)
})

await run('IA-27 model 空串', 'normalizeEditorAiSlot 返回 null', async () => {
	const actual = normalizeEditorAiSlot({ provider: 'p', model: '' })
	assert.equal(actual, null)
	return j(actual)
})

await run('IA-28 provider/model 200 字符', 'MAX_FIELD=200：返回规范化对象，长度均为 200', async () => {
	const value = normalizeEditorAiSlot({ provider: 'a'.repeat(200), model: 'b'.repeat(200) })
	assert.ok(value)
	assert.equal(value.provider.length, 200)
	assert.equal(value.model.length, 200)
	return `provider=${value.provider.length}; model=${value.model.length}`
})

await run('IA-29 provider/model 201 字符', 'MAX_FIELD=200：返回 null', async () => {
	const actual = normalizeEditorAiSlot({ provider: 'a'.repeat(201), model: 'b' })
	const actual2 = normalizeEditorAiSlot({ provider: 'a', model: 'b'.repeat(201) })
	assert.equal(actual, null)
	assert.equal(actual2, null)
	return `provider201=${j(actual)}; model201=${j(actual2)}`
})

await run('IA-30 Unicode/emoji/组合字符', '非空 Unicode/emoji/组合字符槽位保留 trim 后值', async () => {
	const actual = normalizeEditorAiSlot({ provider: '  供应商😀 ', model: 'modèle\u0301' })
	assert.deepEqual(actual, { provider: '供应商😀', model: 'modèle\u0301' })
	return j(actual)
})

await run('IA-31 reasoningEffort 201 字符', '超长 reasoningEffort 被丢弃，provider/model 保留，无 201 字符字段', async () => {
	const actual = normalizeEditorAiSlot({ provider: 'p', model: 'm', reasoningEffort: 'x'.repeat(201) })
	assert.deepEqual(actual, { provider: 'p', model: 'm' })
	assert.equal(Object.hasOwn(actual, 'reasoningEffort'), false)
	return j(actual)
})

await run('IA-32 normalize 数组', '数组输入返回 null', async () => {
	const actual = normalizeEditorAiSlot([{ provider: 'p', model: 'm' }])
	assert.equal(actual, null)
	return j(actual)
})

await run('IA-33 __proto__ 原型污染', 'JSON 解析的 __proto__ 键不污染 Object.prototype；槽位仍为 null', async () => {
	const body = JSON.parse('{"__proto__":{"x":1},"provider":"p","model":"m"}')
	const actual = normalizeEditorAiSlot(body)
	assert.equal(Object.prototype.x, undefined)
	assert.deepEqual(actual, { provider: 'p', model: 'm' })
	return `Object.prototype.x=${Object.prototype.x}; slot=${j(actual)}`
})

await run('IA-34 writeEditorAiState {tab:123}', '返回 bad-request，不写盘', async () => {
	const env = caseEnv('ia34')
	const before = fs.existsSync(join(env.DSH_HOME, 'dsh-ide-editor-ai.json'))
	const actual = writeEditorAiState({ tab: 123 }, env)
	const after = fs.existsSync(join(env.DSH_HOME, 'dsh-ide-editor-ai.json'))
	assert.deepEqual(actual, {
		ok: false,
		code: 'bad-request',
		error: 'tab must be { provider, model, reasoningEffort? } or null',
	})
	assert.equal(before, false)
	assert.equal(after, false)
	return `${j(actual)}; fileBefore=${before}; fileAfter=${after}`
})

await run('IA-35 monkeypatch fs.writeFileSync', '探针方法学：写入 monkeypatch 后应可注入异常', async () => {
	const original = fs.writeFileSync
	const marker = () => { throw new Error('simulated EACCES') }
	let observed
	try {
		fs.writeFileSync = marker
		observed = fs.writeFileSync === marker
		try {
			fs.writeFileSync('ignored', 'ignored')
		} catch (error) {
			observed = observed && /simulated EACCES/.test(error.message)
		}
	} finally {
		fs.writeFileSync = original
	}
	assert.equal(observed, true)
	return `patched=${observed}`
})

await run('IA-36 readEditorAiState 非法 JSON', '读到非法 JSON：catch 分支返回 {tab:null,inlineEdit:null}', async () => {
	const env = caseEnv('ia36')
	fs.writeFileSync(join(env.DSH_HOME, 'dsh-ide-editor-ai.json'), '{broken', 'utf8')
	const actual = readEditorAiState(env)
	assert.deepEqual(actual, { tab: null, inlineEdit: null })
	return j(actual)
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
