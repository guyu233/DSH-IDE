#!/usr/bin/env node
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { Readable } from 'node:stream'
import { createEditorAiRouteHandlers } from '../../../../dsh-ide-plugin/peer/editor-ai-routes.mjs'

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
function findRoute(name) {
	const handlers = createEditorAiRouteHandlers({ admitsLaunch: () => name !== 'forbidden' })
	return handlers.handleEditorAi
}
function invoke(handler, { method = 'GET', body = '', contentType = 'application/json', peer = { principal: { kind: 'editor' } } } = {}) {
	const res = {
		headersSent: false,
		status: null,
		body: undefined,
		writeHead(status) {
			this.headersSent = true
			this.status = status
		},
		end(body) {
			this.body = body
		},
	}
	const req = Readable.from([Buffer.from(body)])
	req.method = method
	req.url = '/dsh-ide/editor-ai'
	req.headers = contentType ? { 'content-type': contentType } : {}
	return Promise.resolve(handler(req, res, peer)).then(async () => {
		await new Promise(resolve => setImmediate(resolve))
		return { status: res.status, body: res.body }
	})
}

await run('IA-54 editor-ai 未授权 → 403', 'forbidden 断言：403 code=forbidden', async () => {
	const handler = findRoute('forbidden')
	const actual = await invoke(handler, { method: 'GET' })
	assert.equal(actual.status, 403)
	assert.match(actual.body, /forbidden/)
	return `status=${actual.status}; body=${actual.body}`
})

await run('IA-55 editor-ai 方法 DELETE → 405', '405 GET or POST only', async () => {
	const handler = findRoute('ok')
	const actual = await invoke(handler, { method: 'DELETE' })
	assert.equal(actual.status, 405)
	assert.match(actual.body, /GET or POST only/)
	return `status=${actual.status}; body=${actual.body}`
})

await run('IA-56 editor-ai POST 非法 JSON → 400', '400 code=bad-request，提示 request body must be JSON', async () => {
	const handler = findRoute('ok')
	const actual = await invoke(handler, { method: 'POST', body: '{broken' })
	assert.equal(actual.status, 400)
	assert.match(actual.body, /request body must be JSON/)
	return `status=${actual.status}; body=${actual.body}`
})

await run("IA-57 editor-ai POST tab:'' → 400", '非法槽位在 store 层拒绝，路由返回 400 bad-request', async () => {
	const handler = findRoute('ok')
	const actual = await invoke(handler, { method: 'POST', body: JSON.stringify({ tab: '' }) })
	assert.equal(actual.status, 400)
	assert.match(actual.body, /bad-request/)
	return `status=${actual.status}; body=${actual.body}`
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
