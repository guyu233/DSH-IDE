#!/usr/bin/env node
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { Readable } from 'node:stream'
import { readJsonText } from '../../../../dsh-ide-plugin/peer/json-body.mjs'
import { MAX_CONTROL_JSON_BODY_BYTES, readBoundedBody } from '../../../../dsh-ide-plugin/peer/body.mjs'
import { SESSION_PATHS } from '../../../../dsh-ide-plugin/peer/paths.mjs'
import { createSession } from '../../../../dsh-ide-plugin/peer/session.mjs'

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
function fakeRes() {
	return {
		headersSent: false,
		status: null,
		body: undefined,
		writeHead(status, headers) {
			this.headersSent = true
			this.status = status
			this.headers = headers
		},
		end(body) {
			this.body = body
		},
	}
}
function reqWithBody(body, contentType = 'application/json') {
	const req = Readable.from([Buffer.from(body)])
	req.headers = { 'content-type': contentType }
	return req
}
function fakeCred() {
	const handlers = []
	const webServer = {
		port: 1,
		register(route) {
			handlers.push(route)
			return () => {}
		},
	}
	const inbox = {
		take: async () => null,
		complete: body => ({ ok: false, error: body?.id ?? 'none' }),
		notify: body => (typeof body?.kind === 'string' && body.kind ? { ok: true } : { ok: false, error: 'kind is required' }),
	}
	const session = createSession({
		appDir: null,
		getState: () => ({}),
		start: async () => ({}),
		getStartup: () => ({ target: 'desktop', launchIde: false, source: 'test' }),
		setStartup: () => ({}),
		webServer,
		credentialMatches: value => value === 'secret',
		getCredential: () => 'secret',
		ensurePeer: () => ({}),
		inbox,
	})
	session.register()
	return handlers
}
function invoke(handler, { path, method, body = '', headers = {}, peerScope = { principal: { kind: 'editor' } } }) {
	const res = fakeRes()
	const req = Readable.from([Buffer.from(body)])
	req.method = method
	req.url = path
	req.headers = headers
	return Promise.resolve(handler(req, res, peerScope)).then(async () => {
		await new Promise(resolve => setImmediate(resolve))
		return { status: res.status, body: res.body }
	})
}

const atLimit = MAX_CONTROL_JSON_BODY_BYTES
const overLimit = MAX_CONTROL_JSON_BODY_BYTES + 1

await run('IA-18 json-body 4MiB 边界内', `${atLimit} bytes 原样返回`, async () => {
	const payload = 'x'.repeat(atLimit)
	const text = await readJsonText(reqWithBody(payload, 'application/json; charset=utf-8'), fakeRes(), { maxBytes: MAX_CONTROL_JSON_BODY_BYTES })
	assert.equal(typeof text, 'string')
	assert.equal(Buffer.byteLength(text), atLimit)
	return `chars=${text.length}; bytes=${Buffer.byteLength(text)}; maxBytes=${MAX_CONTROL_JSON_BODY_BYTES}`
})

await run('IA-19 json-body 4MiB+1 超限', `readJsonText 返回 undefined，res 413 payload-too-large`, async () => {
	const res = fakeRes()
	const text = await readJsonText(reqWithBody('x'.repeat(overLimit)), res, { maxBytes: MAX_CONTROL_JSON_BODY_BYTES })
	assert.equal(text, undefined)
	assert.equal(res.status, 413)
	assert.match(res.body, /payload-too-large/)
	return `status=${res.status}; body=${res.body}`
})

await run('IA-20 json-body content-type 变体', '大小写/参数化 application/json 接受；text/plain 返回 415', async () => {
	const mixed = await readJsonText(reqWithBody('{}', 'Application/JSON; charset=utf-8'), fakeRes())
	const wrongRes = fakeRes()
	const wrong = await readJsonText(reqWithBody('{}', 'text/plain'), wrongRes)
	assert.equal(mixed, '{}')
	assert.equal(wrong, undefined)
	assert.equal(wrongRes.status, 415)
	return `mixed=${JSON.stringify(mixed)}; wrong.status=${wrongRes.status}; wrong.body=${wrongRes.body}`
})

await run('IA-21 readBoundedBody 默认 64KiB', '超过 64KiB 返回 null，不超过则原样', async () => {
	const ok = await readBoundedBody(reqWithBody('x'.repeat(64 * 1024), 'application/json'))
	const tooBig = await readBoundedBody(reqWithBody('x'.repeat(64 * 1024 + 1), 'application/json'))
	assert.equal(ok.length, 64 * 1024)
	assert.equal(tooBig, null)
	return `okChars=${ok.length}; over=null`
})

await run('IA-22 session hello POST → 405', 'read-only 控制路由返回 405 GET or HEAD only', async () => {
	const handlers = fakeCred()
	const hello = handlers.find(route => route.path === SESSION_PATHS.hello)
	const out = await invoke(hello.handler, { path: SESSION_PATHS.hello, method: 'POST' })
	assert.equal(out.status, 405)
	assert.match(out.body, /GET or HEAD only/)
	return `status=${out.status}; body=${out.body}`
})

await run('IA-23 session hello 未授权 → 401', '缺 credential 返回 401 unauthorized（不是 200/403）', async () => {
	const handlers = fakeCred()
	const hello = handlers.find(route => route.path === SESSION_PATHS.hello)
	const out = await invoke(hello.handler, {
		path: SESSION_PATHS.hello,
		method: 'GET',
		headers: {},
		peerScope: { principal: { kind: 'none' } },
	})
	assert.equal(out.status, 401)
	assert.match(out.body, /unauthorized/)
	return `status=${out.status}; body=${out.body}`
})

await run('IA-24 session result 非法 JSON → 400', 'body 不是 JSON 时返回 400 invalid JSON，不调用 complete', async () => {
	const handlers = fakeCred()
	const result = handlers.find(route => route.path === SESSION_PATHS.result)
	const out = await invoke(result.handler, {
		path: SESSION_PATHS.result,
		method: 'POST',
		body: '{bad',
		headers: { 'content-type': 'application/json' },
	})
	assert.equal(out.status, 400)
	assert.match(out.body, /invalid JSON/)
	return `status=${out.status}; body=${out.body}`
})

await run('IA-25 session result 超限 → 413', '4MiB+1 body 返回 413 payload-too-large', async () => {
	const handlers = fakeCred()
	const result = handlers.find(route => route.path === SESSION_PATHS.result)
	const out = await invoke(result.handler, {
		path: SESSION_PATHS.result,
		method: 'POST',
		body: 'x'.repeat(overLimit),
		headers: { 'content-type': 'application/json' },
	})
	assert.equal(out.status, 413)
	assert.match(out.body, /payload-too-large/)
	return `status=${out.status}; body=${out.body}`
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
