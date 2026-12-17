/**
 * Two lifecycle instances must not share PID or process-level hook state.
 */
import assert from 'node:assert/strict'
import { createProcessControl } from '../src/adapters/runtime/process-control.ts'
import { createProcessOwnership } from '../src/kernel/process/ownership.ts'

const SIGNALS = ['exit', 'SIGINT', 'SIGTERM']
const baseline = Object.fromEntries(SIGNALS.map((signal) => [signal, process.listenerCount(signal)]))

const a = createProcessOwnership({ control: createProcessControl() })
const b = createProcessOwnership({ control: createProcessControl() })

const releaseA = a.installHostExitHooks(() => {})
for (const signal of SIGNALS) {
	assert.equal(process.listenerCount(signal), baseline[signal] + 1, `${signal}: A installed one listener`)
}
assert.equal(a.getIdePid(), null, 'A starts with no PID')
assert.equal(b.getIdePid(), null, 'B starts with no PID')

const releaseB = b.installHostExitHooks(() => {})
for (const signal of SIGNALS) {
	assert.equal(process.listenerCount(signal), baseline[signal] + 2, `${signal}: B installs a second listener`)
}

a.trackIde(111)
assert.equal(a.getIdePid(), 111, 'A tracks its own PID')
assert.equal(b.getIdePid(), null, 'A PID tracking must not touch B')

releaseA()
for (const signal of SIGNALS) {
	assert.equal(process.listenerCount(signal), baseline[signal] + 1, `${signal}: releasing A keeps B installed`)
}
assert.equal(b.getIdePid(), null, 'releasing A must not touch B PID')

releaseB()
for (const signal of SIGNALS) {
	assert.equal(process.listenerCount(signal), baseline[signal], `${signal}: all listeners return to baseline`)
}

console.log('OK lifecycle double-instance: isolated')
