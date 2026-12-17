#!/usr/bin/env node
/**
 * Online: GET /dsh-ide/apps with editor credential ? { apps: ["dsh-ide"] }.
 * Skips cleanly when no EditorPeer discovery is published.
 */
import { CREDENTIAL_FILE, ENDPOINT_FILE, readCredential, readEndpoint } from '../src/adapters/dsh-channel/endpoint.ts'

const endpoint = readEndpoint()
const cred = readCredential()
if (!endpoint?.port || endpoint?.version !== 2 || endpoint?.ticket !== undefined || !cred?.credential) {
	console.log(`SKIP no EditorPeer discovery at ${ENDPOINT_FILE} / ${CREDENTIAL_FILE}`)
	process.exit(0)
}

const base = `http://${endpoint.host ?? '127.0.0.1'}:${endpoint.port}`
const res = await fetch(`${base}/dsh-ide/apps`, {
	headers: { authorization: `DshEditor ${cred.credential}`, accept: 'application/json' },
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
