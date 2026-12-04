#!/usr/bin/env node
/**
 * Online focus-only launch: POST /dsh-ide/launch { app: "dsh-ide" } (no path).
 * Side-effectful (may spawn IDE). Times out instead of hanging on cold fixOut.
 * Skip when no endpoint. Set DSH_IDE_PROBE_LAUNCH=0 to force skip.
 */
import { ENDPOINT_FILE, readEndpoint } from '../lib/endpoint.mjs'

if (process.env.DSH_IDE_PROBE_LAUNCH === '0') {
	console.log('SKIP DSH_IDE_PROBE_LAUNCH=0')
	process.exit(0)
}

const endpoint = readEndpoint()
if (!endpoint?.port || !endpoint?.ticket) {
	console.log(`SKIP no endpoint at ${ENDPOINT_FILE}`)
	process.exit(0)
}

const base = `http://${endpoint.host ?? '127.0.0.1'}:${endpoint.port}`
const controller = new AbortController()
const timer = setTimeout(() => controller.abort(), 20_000)
let res
try {
	res = await fetch(`${base}/dsh-ide/launch`, {
		method: 'POST',
		signal: controller.signal,
		headers: {
			authorization: `DshIde ${endpoint.ticket}`,
			'content-type': 'application/json',
			accept: 'application/json',
		},
		body: JSON.stringify({ app: 'dsh-ide' }),
	})
} catch (error) {
	clearTimeout(timer)
	if (error?.name === 'AbortError') {
		console.error('FAIL launch timed out after 20s (Host may still be walking fixOut; reload dsh-ide plugin after refactor)')
		process.exit(1)
	}
	console.error(`FAIL launch transport: ${error}`)
	process.exit(1)
}
clearTimeout(timer)

const body = await res.json().catch(() => ({}))
if (!res.ok || body.ok !== true) {
	console.error(`FAIL launch http=${res.status} body=${JSON.stringify(body).slice(0, 300)}`)
	process.exit(1)
}
console.log(`OK focus-only launch reused=${!!body.reused} phase=${body.phase ?? '?'} pid=${body.pid ?? '?'}`)
