/**
 * Editor access policy must be registered on the INJECT scope.
 *
 * installEditorAccessPolicy() runs inside ctx.inject(...). Registering the
 * policy on the outer ctx means a remoteAccess/typert flap re-runs the
 * callback and stacks a second registerPolicy('editor') that no dispose ever
 * removes.
 */
import assert from 'node:assert/strict'
import { installEditorAccessPolicy } from '../src/adapters/dsh-channel/editor-access.ts'

const registered = []
const outerEffects = []
const scopeEffects = []
const seen = []

function makeScope(label, sink) {
	return {
		effect(fn) {
			seen.push(label)
			const dispose = fn()
			sink.push(dispose)
			return dispose
		},
	}
}

const ctx = makeScope('outer', outerEffects)
let injected
ctx.inject = (deps, cb) => {
	assert.deepEqual(deps, ['remoteAccess', 'typert', 'sessions', 'workspaceRegistry'])
	injected = cb
	return () => {}
}

const traces = []
installEditorAccessPolicy(ctx, (msg) => traces.push(msg))
assert.equal(typeof injected, 'function', 'must inject its services')

const scope = makeScope('scope', scopeEffects)
scope.remoteAccess = {
	registerPolicy(name, policy) {
		registered.push({ name, policy })
		return () => {
			const index = registered.findIndex((row) => row.policy === policy)
			if (index >= 0) registered.splice(index, 1)
		}
	},
}
scope.typert = { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] }
scope.sessions = { list: () => [] }
scope.workspaceRegistry = { list: () => [] }

seen.length = 0
injected(scope)

assert.deepEqual(seen, ['scope'], 'policy effect must land on the inject scope only')
assert.equal(registered.length, 1, 'policy registered exactly once')
assert.equal(registered[0].name, 'editor', 'policy name must stay editor')
assert.ok(traces.some((line) => /editor remote access policy registered/.test(line)))

// Service flap: re-running the callback must not stack an outer-scope effect.
seen.length = 0
injected(scope)
assert.deepEqual(seen, ['scope'], 're-injection must still use the inject scope')
assert.equal(registered.length, 2, 'second registration belongs to the new inject scope')

// Disposing the inject scope must withdraw the policy again.
for (const dispose of scopeEffects.splice(0)) {
	if (typeof dispose === 'function') dispose()
}
assert.equal(registered.length, 0, 'inject scope dispose must withdraw every policy')
assert.equal(outerEffects.length, 0, 'no effect may be left on the outer ctx')

console.log('OK editor access policy lives on the inject scope')
