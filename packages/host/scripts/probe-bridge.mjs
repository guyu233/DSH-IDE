#!/usr/bin/env node
/**
 * Probes the EditorPeer session chain (Scheme D).
 *
 * Usage: node scripts/probe-bridge.mjs
 *
 * Reads ticketless endpoint + credential file, then checks:
 * hello → render → one unary RPC → WebSocket upgrade (101 expectation).
 * Credential never logged in full.
 */

import { randomBytes } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import {
	CREDENTIAL_FILE,
	ENDPOINT_FILE,
	readCredential as loadCredential,
	readEndpoint as loadEndpoint,
} from '../src/adapters/dsh-channel/endpoint.ts'

function fail(message) {
	console.error(`FAIL ${message}`)
	process.exitCode = 1
}

function readDiscovery() {
	const endpoint = loadEndpoint()
	const cred = loadCredential()
	if (!endpoint) {
		fail(`no endpoint file at ${ENDPOINT_FILE}`)
		return null
	}
	if (endpoint.version !== 2 || endpoint.ticket !== undefined) {
		fail('product endpoint must be version 2 without ticket')
		return null
	}
	if (!cred?.credential) {
		fail(`no editor credential at ${CREDENTIAL_FILE}`)
		return null
	}
	return { endpoint, credential: cred.credential }
}

function probeWebSocket(endpoint, credential) {
	return new Promise((resolve) => {
		const host = endpoint.host ?? '127.0.0.1'
		const path = endpoint.wsPath ?? '/api/remote.mux'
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
				authorization: `DshEditor ${credential}`,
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
	const discovery = readDiscovery()
	if (!discovery) return
	const { endpoint, credential } = discovery

	if (typeof endpoint.port !== 'number') {
		return fail('endpoint missing port')
	}

	const base = `http://${endpoint.host ?? '127.0.0.1'}:${endpoint.port}`
	const auth = { authorization: `DshEditor ${credential}` }

	// 1. hello
	let hello
	try {
		const res = await fetch(`${base}/dsh-ide/hello`, { headers: auth })
		hello = await res.json()
		console.log(`hello: http=${res.status} ok=${hello.ok} state=${hello.state?.phase} port=${hello.port}`)
	} catch (error) {
		return fail(`hello unreachable: ${error}`)
	}
	if (!hello.ok) return fail('hello rejected the editor credential')

	// 2. render
	let html = ''
	try {
		const res = await fetch(`${base}${hello.renderPath}`, { headers: auth })
		html = await res.text()
		console.log(`render: http=${res.status} bytes=${html.length} hasBoot=${html.includes('__DSH_BOOT__')}`)
	} catch (error) {
		return fail(`render unreachable: ${error}`)
	}
	if (!html.includes('<script')) return fail('render returned no script tags')

	// 3. one unary RPC (Host-native /api)
	const rpcUrl = `${base}${hello.apiBase ?? '/api'}/session/list`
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

	// 4. WebSocket upgrade direct to Host mux
	const ws = await probeWebSocket(endpoint, credential)
	console.log(`ws: ${ws.detail}`)
	if (!ws.ok) {
		return fail(`websocket upgrade failed: ${ws.detail}`)
	}

	console.log(`OK EditorPeer chain: hello + render + rpc (${parsed.result.value.items.length} session(s)) + ws 101`)
}

main()
