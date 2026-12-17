#!/usr/bin/env node
/**
 * Online ensure-only launch: POST /dsh-ide/launch { app: "dsh-ide" } (no path, no focus).
 * Wire: omit/false focus = ensure-running (L2 isEnsureOnlyFocus). Intentional focus needs focus:true.
 * Side-effectful (may spawn IDE). Skip when no endpoint. Set DSH_IDE_PROBE_LAUNCH=0 to force skip.
 */
import { CREDENTIAL_FILE, ENDPOINT_FILE, readCredential, readEndpoint } from '../src/adapters/dsh-channel/endpoint.ts'

if (process.env.DSH_IDE_PROBE_LAUNCH === '0') {
	console.log('SKIP DSH_IDE_PROBE_LAUNCH=0')
	process.exit(0)
}

const endpoint = readEndpoint()
const cred = readCredential()
if (!endpoint?.port || endpoint?.version !== 2 || endpoint?.ticket !== undefined || !cred?.credential) {
	console.log(`SKIP no EditorPeer discovery at ${ENDPOINT_FILE} / ${CREDENTIAL_FILE}`)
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
			authorization: `DshEditor ${cred.credential}`,
			'content-type': 'application/json',
			accept: 'application/json',
		},
		body: JSON.stringify({ app: 'dsh-ide' }),
	})
} catch (error) {
	clearTimeout(timer)
	if (error?.name === 'AbortError') {
		console.error('FAIL launch timed out after 20s (Peer/cold start hung; check borrow/spawn, not fixOut)')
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
