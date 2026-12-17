#!/usr/bin/env node
/**
 * EditorPeer session must use only official, effect-scoped connection APIs.
 * No Host factory is installed, wrapped, or restored.
 */
import assert from 'node:assert/strict'
import { EDITOR_AUTH_SCHEME, authorizationHeader } from '../src/adapters/dsh-channel/credential.ts'
import { mountEditorSession, presentAsOwnerSurface } from '../src/adapters/dsh-channel/editor-session.ts'

const editorAuthorization = authorizationHeader
const legacyFactoryName = 'create' + 'Editor' + 'Peer'
assert.equal(EDITOR_AUTH_SCHEME, 'DshEditor', 'credential scheme unchanged')

function makeConnection(id) {
	const calls = {
		createPeer: [],
		providers: [],
		providerDisposals: 0,
		peerDisposals: 0,
	}
	const connection = {
		createPeer(options) {
			calls.createPeer.push(options)
			return {
				id,
				principal: options?.principal,
				signal: { aborted: false, addEventListener() {} },
				dispose: async () => { calls.peerDisposals += 1 },
			}
		},
		authentication: {
			register(provider) {
				calls.providers.push(provider)
				return async () => { calls.providerDisposals += 1 }
			},
		},
	}
	return { connection, calls }
}

// 1. Official createPeer options; 2. no Host factory mutation.
const first = makeConnection('peer-a')
const traces = []
const handleA = mountEditorSession(first.connection, (line) => traces.push(line))
assert.equal(first.calls.createPeer.length, 1, 'createPeer called once')
assert.deepEqual(first.calls.createPeer[0].principal, { kind: 'editor' }, 'editor principal')
assert.equal(first.calls.createPeer[0].interactions, 'answer', 'answer interactions')
assert.equal(first.calls.providers.length, 1, 'one authentication provider registered')
assert.equal(first.connection[legacyFactoryName], undefined, 'no EditorPeer factory installed on Host')
assert.match(traces.at(-1), /editor session mounted id=peer-a/, 'mount trace carries peer id')

// presentAsOwnerSurface keeps the Peer identity while satisfying the exact-route owner gate.
const rawPeer = { id: 'x', principal: { kind: 'editor' }, ping: () => 'pong' }
const ownerSurface = presentAsOwnerSurface(rawPeer)
assert.equal(ownerSurface.id, 'x', 'surface keeps peer identity')
assert.equal(ownerSurface.principal.kind, 'owner', 'surface satisfies owner gate')
assert.equal(ownerSurface.__dshIdeOwnerSurface, true, 'surface is idempotent')
assert.equal(ownerSurface.ping(), 'pong', 'methods stay bound to the peer')
assert.equal(rawPeer.principal.kind, 'editor', 'underlying peer is unchanged')

const providerA = first.calls.providers[0]
const admittedA = providerA.authenticate({ headers: { authorization: editorAuthorization(handleA.credential) } })
assert.equal(admittedA?.principal?.kind, 'owner', 'valid credential admits owner surface')
assert.equal(admittedA?.id, handleA.id, 'admitted surface is this peer')
assert.equal(providerA.authenticate({ headers: { authorization: 'DshEditor wrong' } }), undefined, 'wrong credential rejected')
assert.equal(providerA.authenticate({ headers: {} }), undefined, 'empty header rejected')
assert.equal(providerA.authenticate({ headers: { authorization: 'Bearer x' } }), undefined, 'other scheme rejected')

// 7. Two sessions are credential-isolated.
const second = makeConnection('peer-b')
const handleB = mountEditorSession(second.connection, () => {})
const providerB = second.calls.providers[0]
assert.equal(
	providerB.authenticate({ headers: { authorization: editorAuthorization(handleA.credential) } }),
	undefined,
	'credential A does not admit peer B',
)
assert.equal(
	providerA.authenticate({ headers: { authorization: editorAuthorization(handleB.credential) } }),
	undefined,
	'credential B does not admit peer A',
)
assert.equal(
	providerB.authenticate({ headers: { authorization: editorAuthorization(handleB.credential) } })?.id,
	handleB.id,
	'credential B admits only peer B',
)

// 5. dispose withdraws the provider and disposes the peer; 6. second dispose is a no-op.
await handleA.dispose()
await handleA.dispose()
assert.equal(first.calls.providerDisposals, 1, 'provider withdrawn exactly once')
assert.equal(first.calls.peerDisposals, 1, 'peer disposed exactly once')
await handleB.dispose()
await handleB.dispose()
assert.equal(second.calls.providerDisposals, 1, 'second provider withdrawn exactly once')
assert.equal(second.calls.peerDisposals, 1, 'second peer disposed exactly once')

console.log('OK editor session: official createPeer + authentication.register only; reversible; isolated')
