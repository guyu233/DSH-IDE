/**
 * EditorPeer admission: authenticated editor Peers are presented as the owner
 * Remote surface (stock `/api` exact routes + Gateway are owner-gated; the live
 * fetch handler is closed over at connection apply time).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installEditorPeerContract } from '../peer/install-editor-peer-contract.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'peer/install-editor-peer-contract.mjs'), 'utf8')
assert.match(source, /presentAsOwnerSurface/)
assert.match(source, /installAuthenticationElevation/)
assert.match(source, /wrapSharedFetchHandler\(connection,\s*trace\)/)

const authProviders = []
const connection = {
	createEditorPeer() {},
	createPeer() {
		return {
			id: 'p',
			principal: { kind: 'editor' },
			signal: { aborted: false, addEventListener() {} },
			dispose: async () => {},
		}
	},
	authentication: {
		register(provider) {
			authProviders.push(provider)
			return async () => {}
		},
	},
	createSharedFetchHandler(channel) {
		assert.equal(channel, '/api')
		return {
			requestBodyMode: () => 'buffered',
			fetch(_request, peer) {
				return new Response(JSON.stringify({ kind: peer?.principal?.kind }), {
					status: 200,
					headers: { 'content-type': 'application/json' },
				})
			},
		}
	},
}

const traces = []
installEditorPeerContract(connection, (msg) => traces.push(msg))
assert.ok(traces.some((line) => /auth elevates editor/.test(line)))
assert.ok(typeof connection.authentication.register === 'function')

// Simulate a provider registered after elevation wrap (native createEditorPeer path).
let admitted
connection.authentication.register({
	authenticate() {
		return { id: 'editor-peer', principal: { kind: 'editor' } }
	},
})
admitted = authProviders.at(-1).authenticate({})
assert.equal(admitted.principal.kind, 'owner')
assert.equal(admitted.id, 'editor-peer')

const handler = connection.createSharedFetchHandler('/api')
const res = await handler.fetch(
	new Request('http://127.0.0.1/api/dsh-context/facts'),
	{ principal: { kind: 'editor' }, id: 'e1' },
)
assert.equal(res.status, 200)
assert.equal((await res.json()).kind, 'owner')

console.log('OK editor auth+fetch present as owner surface')
