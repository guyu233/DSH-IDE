#!/usr/bin/env node
/**
 * Editor remote-access policy shape: global + session + workspace bindings and
 * live endpoint enumeration.
 */
import assert from 'node:assert/strict'
import { installEditorAccessPolicy } from '../src/adapters/dsh-channel/editor-access.ts'

let registered
const disposers = []
let outerEffectCalls = 0
const ctx = {
	inject(names, callback) {
		assert.deepEqual(names, ['remoteAccess', 'typert', 'sessions', 'workspaceRegistry'])
		// A real Cordis inject callback receives a context scope, which carries
		// effect() so registrations made inside it are disposed on re-injection.
		callback({
			effect(factory) {
				const dispose = factory()
				if (typeof dispose === 'function') disposers.push(dispose)
				return dispose
			},
			remoteAccess: {
				registerPolicy(kind, policy) {
					registered = { kind, policy }
					return () => {}
				},
			},
			typert: {
				local: {
					list: () => [{ namespace: 'session', method: 'list' }, { namespace: 'workspace', method: 'follow' }],
				},
				remotes: { list: () => [] },
				listPackages: () => [{ model: { events: [{ name: 'api-session/added' }] } }],
			},
			sessions: { list: () => [{ id: 'session-1' }] },
			workspaceRegistry: { list: () => [{ id: 'workspace-1' }] },
		})
	},
	effect(factory) {
		outerEffectCalls += 1
		const dispose = factory()
		if (typeof dispose === 'function') disposers.push(dispose)
		return dispose
	},
}

installEditorAccessPolicy(ctx, () => {})
assert.equal(registered?.kind, 'editor')
assert.equal(outerEffectCalls, 0, 'policy must not register on the outer ctx')
const bindings = registered.policy.bindings()
assert.equal(bindings.length, 3)
assert.equal(bindings[0].resource.kind, 'global')
assert.ok(bindings[0].role.actions.includes('session/list'))
assert.ok(bindings[0].role.actions.includes('event:api-session/added'))
assert.deepEqual(bindings[1].resource, { kind: 'session', id: 'session-1' })
assert.deepEqual(bindings[2].resource, { kind: 'workspace', id: 'workspace-1' })
assert.match(registered.policy.explain({ action: 'session/list' }), /session\/list/)
for (const dispose of disposers.splice(0)) dispose()

console.log('OK editor remote-access policy shape (global/session/workspace + events)')
