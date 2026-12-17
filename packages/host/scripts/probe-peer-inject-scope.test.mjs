/**
 * attachPeer must register its session lifecycle on the INJECT scope.
 *
 * This probe executes attachPeer with a minimal Cordis-shaped ctx. It is the
 * execution counterpart to probe-inject-scope.test.mjs (source pin): if the
 * session effect were registered on the outer ctx, a webServer/connection
 * flap would stack a second session registration and a second shutdown.
 */
import assert from 'node:assert/strict'
import { attachPeer } from '../src/adapters/dsh-channel/attach.ts'

const connection = {
	disposed: false,
	createPeer() {
		return {
			id: 'peer-1',
			principal: { kind: 'editor' },
			signal: { aborted: false, addEventListener() {} },
			dispose: async () => {},
		}
	},
	authentication: { register: () => async () => {} },
}
const webServer = { register: () => () => {} }

const outerDisposers = []
const innerDisposers = []
const seen = []

function makeScope(label, disposers) {
	return {
		effect(fn) {
			seen.push(label)
			const dispose = fn()
			disposers.push(dispose)
			return dispose
		},
	}
}

const outer = makeScope('outer', outerDisposers)
outer.connection = connection
outer['connection.authentication'] = connection.authentication
outer.webServer = webServer

/** Scope handed to the access-policy injection (its own services). */
function accessScope() {
	const scope = makeScope('access', outerDisposers)
	scope.remoteAccess = { registerPolicy: () => () => {} }
	scope.typert = {}
	scope.sessions = { list: () => [] }
	scope.workspaceRegistry = { list: () => [] }
	return scope
}

const inner = makeScope('inner', innerDisposers)
inner.connection = connection
inner['connection.authentication'] = connection.authentication
inner.webServer = webServer

let peerInject
outer.inject = (deps, cb) => {
	if (Array.isArray(deps) && deps.includes('webServer')) {
		peerInject = cb
		return () => {}
	}
	cb(accessScope())
	return () => {}
}

const launch = {
	appDir: null,
	getStartup: () => ({ target: 'desktop', launchIde: false, source: 'default' }),
	setStartup: () => ({ ok: false }),
	getState: () => ({}),
	start: async () => ({ ok: false }),
	teardown: () => {},
	getIdePid: () => null,
	borrowManifestPath: () => '/tmp/borrow-manifest.json',
	onPeerReady: () => {},
	installHostExitHooks: () => () => {},
}
const inbox = { ask() {}, take() {}, complete() {}, dispose() {} }

attachPeer(outer, launch, inbox)
assert.equal(typeof peerInject, 'function', 'attachPeer must inject webServer/connection')

seen.length = 0
peerInject(inner)

assert.ok(seen.includes('inner'), 'session lifecycle effect must land on the inject scope')
assert.equal(
	seen.filter((label) => label === 'outer').length,
	0,
	'no outer-scope effect may be registered from inside the peer inject callback',
)
assert.ok(innerDisposers.length >= 1, 'inject scope must own at least one disposer')

// Disposing the inject scope must tear the session down without throwing.
for (const dispose of innerDisposers.splice(0)) {
	if (typeof dispose === 'function') dispose()
}

console.log('OK attachPeer session effect executes on the inject scope')
