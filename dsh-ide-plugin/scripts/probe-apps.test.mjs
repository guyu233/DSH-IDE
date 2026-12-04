#!/usr/bin/env node
/**
 * Online: GET /dsh-ide/apps with door ticket → { apps: ["dsh-ide"] }.
 * Skips cleanly when no endpoint is published.
 */
import { ENDPOINT_FILE, readEndpoint } from '../lib/endpoint.mjs'

const endpoint = readEndpoint()
if (!endpoint?.port || !endpoint?.ticket) {
	console.log(`SKIP no endpoint at ${ENDPOINT_FILE}`)
	process.exit(0)
}

const base = `http://${endpoint.host ?? '127.0.0.1'}:${endpoint.port}`
const res = await fetch(`${base}/dsh-ide/apps`, {
	headers: { authorization: `DshIde ${endpoint.ticket}`, accept: 'application/json' },
})
const body = await res.json().catch(() => ({}))
if (!res.ok) {
	console.error(`FAIL apps http=${res.status} body=${JSON.stringify(body).slice(0, 200)}`)
	process.exit(1)
}
if (!Array.isArray(body.apps) || !body.apps.includes('dsh-ide')) {
	console.error(`FAIL apps shape ${JSON.stringify(body)}`)
	process.exit(1)
}
console.log(`OK apps catalog [${body.apps.join(', ')}]`)
