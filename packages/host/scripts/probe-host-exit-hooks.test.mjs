/**
 * Host exit hooks must be reversible.
 *
 * installHostExitHooks() adds process-level listeners so a Host crash still
 * reaps the IDE. Once the plugin is unloaded the IDE is already torn down, so
 * the listeners are pure residue — and `lastExitHandler` keeps the last
 * callback alive forever.
 */
import assert from 'node:assert/strict'
import { createProcessControl } from '../src/adapters/runtime/process-control.ts'
import { createProcessOwnership } from '../src/kernel/process/ownership.ts'

const SIGNALS = ['exit', 'SIGINT', 'SIGTERM']
const before = Object.fromEntries(SIGNALS.map((s) => [s, process.listenerCount(s)]))
const lifecycle = createProcessOwnership({ control: createProcessControl() })

const calls = []
const release = lifecycle.installHostExitHooks((signal) => calls.push(signal))
assert.equal(typeof release, 'function', 'install must hand back a release')

for (const signal of SIGNALS) {
	assert.equal(
		process.listenerCount(signal),
		before[signal] + 1,
		`${signal} listener installed while the plugin is live`,
	)
}

release()

for (const signal of SIGNALS) {
	assert.equal(
		process.listenerCount(signal),
		before[signal],
		`${signal} listener must be removed on plugin unload`,
	)
}
assert.deepEqual(calls, [], 'a released hook must not fire')

// A later enable must be able to install again (module state must reset).
const release2 = lifecycle.installHostExitHooks(() => {})
for (const signal of SIGNALS) {
	assert.equal(
		process.listenerCount(signal),
		before[signal] + 1,
		`${signal} listener reinstalled after a full release`,
	)
}
release2()
for (const signal of SIGNALS) {
	assert.equal(process.listenerCount(signal), before[signal], `${signal} residue after second release`)
}

console.log('OK host exit hooks install and release cleanly')
