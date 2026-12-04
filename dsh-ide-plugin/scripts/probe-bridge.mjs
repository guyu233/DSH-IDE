#!/usr/bin/env node
/**
 * Probes the dsh-ide door.
 *
 * Usage: node scripts/probe-bridge.mjs
 *
 * Reads `~/.dsh/dsh-ide-endpoint.json`, then checks:
 * hello → render → one unary RPC → WebSocket upgrade (101 expectation).
 * No port guessing, no ticket guessing. Ticket never logged in full.
 */

import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { request as httpRequest } from 'node:http'

const ENDPOINT_FILE = join(homedir(), '.dsh', 'dsh-ide-endpoint.json')

function fail(message) {
	console.error(`FAIL ${message}`)
	process.exitCode = 1
}

function readEndpoint() {
	try {
		return JSON.parse(readFileSync(ENDPOINT_FILE, 'utf8'))
	} catch (error) {
		fail(`no endpoint file at ${ENDPOINT_FILE}: ${error.message}`)
		return null
	}
}

function probeWebSocket(endpoint) {
	return new Promise((resolve) => {
		const host = endpoint.host ?? '127.0.0.1'
		const path = endpoint.wsPath ?? '/dsh-ide/ws'
		const req = httpRequest({
			host,
			port: endpoint.port,
			path,
			method: 'GET',
			headers: {
				connection: 'Upgrade',
				upgrade: 'websocket',
				'sec-websocket-version': '13',
				'sec-websocket-key': randomBytes(16).toString('base64'),
				authorization: `DshIde ${endpoint.ticket}`,
				origin: `http://${host}:${endpoint.port}`,
			},
		})
		const timer = setTimeout(() => {
			req.destroy()
			resolve({ ok: false, detail: 'websocket upgrade timed out' })
		}, 5000)
		req.on('upgrade', (res) => {
			clearTimeout(timer)
			res.socket.destroy()
			resolve({ ok: res.statusCode === 101, detail: `status=${res.statusCode}` })
		})
		req.on('response', (res) => {
			clearTimeout(timer)
			res.resume()
			resolve({ ok: false, detail: `expected 101, got ${res.statusCode}` })
		})
		req.on('error', (error) => {
			clearTimeout(timer)
			resolve({ ok: false, detail: String(error.message ?? error) })
		})
		req.end()
	})
}

async function main() {
	const endpoint = readEndpoint()
	if (!endpoint) return

	if (typeof endpoint.port !== 'number' || !endpoint.ticket) {
		return fail('endpoint missing port or ticket')
	}

	const base = `http://${endpoint.host ?? '127.0.0.1'}:${endpoint.port}`
	const auth = { authorization: `DshIde ${endpoint.ticket}` }

	// 1. hello
	let hello
	try {
		const res = await fetch(`${base}/dsh-ide/hello`, { headers: auth })
		hello = await res.json()
		console.log(`hello: http=${res.status} ok=${hello.ok} state=${hello.state?.phase} port=${hello.port}`)
	} catch (error) {
		return fail(`hello unreachable: ${error}`)
	}
	if (!hello.ok) return fail('hello rejected the ticket')

	// 2. render (the page the IDE will show)
	let html = ''
	try {
		const res = await fetch(`${base}${hello.renderPath}`, { headers: auth })
		html = await res.text()
		console.log(`render: http=${res.status} bytes=${html.length} hasBoot=${html.includes('__DSH_BOOT__')}`)
	} catch (error) {
		return fail(`render unreachable: ${error}`)
	}
	if (!html.includes('<script')) return fail('render returned no script tags')

	// 3. one unary RPC
	const rpcUrl = `${base}${hello.apiBase}/session/list`
	const envelope = {
		type: 'client-request',
		rpcId: crypto.randomUUID(),
		method: 'session/list',
		payload: { args: { _request: {} } },
	}
	let parsed
	try {
		const res = await fetch(rpcUrl, {
			method: 'POST',
			headers: { ...auth, 'content-type': 'application/json' },
			body: JSON.stringify(envelope),
		})
		if (!res.ok) return fail(`rpc transport failed: HTTP ${res.status}`)
		parsed = await res.json()
	} catch (error) {
		return fail(`rpc unreachable: ${error}`)
	}

	if (parsed?.type !== 'server-response' || parsed?.result?.ok !== true) {
		console.log(JSON.stringify(parsed).slice(0, 300))
		return fail('rpc returned a server failure')
	}
	if (!Array.isArray(parsed.result?.value?.items)) {
		console.log(JSON.stringify(parsed).slice(0, 300))
		return fail('rpc returned no session list')
	}
	console.log(`rpc: sessions=${parsed.result.value.items.length}`)

	// 4. WebSocket upgrade through the door (Authorization only — no query ticket)
	const ws = await probeWebSocket(endpoint)
	console.log(`ws: ${ws.detail}`)
	if (!ws.ok) {
		return fail(`websocket upgrade failed: ${ws.detail}`)
	}

	console.log(`OK door chain: hello + render + rpc (${parsed.result.value.items.length} session(s)) + ws 101`)
}

main()
