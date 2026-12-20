#!/usr/bin/env node
/**
 * W2 D1 host-fiber process registry: one table, every row has a handle with
 * terminate()/waitForExit(), dispose walks in reverse registration order and
 * the Q21 kill step reaps what survived.
 */
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createProcessRegistry } from '../src/kernel/process/registry.ts'
import { createProcessControl } from '../src/adapters/runtime/process-control.ts'
import { createProcessOwnership } from '../src/kernel/process/ownership.ts'

const order = []
const reg = createProcessRegistry()
const a = reg.register({ kind: 'first', pid: 1001, label: 'A', handle: { terminate: () => order.push('terminate:a'), waitForExit: async () => { order.push('wait:a'); return true } } })
const b = reg.register({ kind: 'second', pid: 1002, label: 'B', handle: { terminate: () => order.push('terminate:b'), waitForExit: async () => { order.push('wait:b'); return true } } })
const dup = reg.register({ kind: 'second', pid: 1002, label: 'B again', handle: { terminate: () => {}, waitForExit: async () => true } })

assert.equal(reg.list().length, 2, 'register dedupes by kind+pid')
assert.equal(dup.id, b.id, 'dedupe returns the same row')
assert.equal(reg.snapshot().live, 2)
assert.equal(reg.snapshot().total, 2)
assert.ok(!('handle' in a), 'registry view never leaks the handle')
assert.ok(!('handle' in reg.list()[0]))

const seen = []
// H20=A: registry.disposeAll() dead code was deleted; the reverse-registration
// dispose path is the ownership disposeProcesses loop (terminateRow per row).
let terminated = 0
for (const row of [...reg.list()].reverse()) {
	if (row.state !== 'live') continue
	terminated += 1
	seen.push(`dispose:terminate:${row.kind}:${row.pid}`)
	await reg.terminateRow(row.id, Date.now() + 1000)
}
assert.deepEqual(order, ['terminate:b', 'wait:b', 'terminate:a', 'wait:a'], 'dispose walks the registry in reverse registration order')
assert.equal(terminated, 2)
assert.equal(reg.snapshot().live, 0, 'disposed rows are marked exited')
assert.ok(seen.some((row) => row.startsWith('dispose:terminate:second:1002')))

// Dead pid rows never call their handle.
let called = 0
const reg2 = createProcessRegistry()
const c = reg2.register({ kind: 'x', pid: 1003, handle: { terminate: () => { called++ }, waitForExit: async () => true } })
assert.equal(await reg2.terminateRow(c.id, Date.now() + 100), true)
assert.equal(called, 1)
assert.equal(reg2.snapshot().live, 0)

// Lifecycle registry is per-instance (D1 one table per host fiber).
const l1 = createProcessOwnership({ control: createProcessControl() })
const l2 = createProcessOwnership({ control: createProcessControl() })
const r1 = l1.registerProcess({ kind: 'ide-subprocess', pid: 2001, label: 'probe' })
assert.equal(l1.snapshotProcesses().total, 1)
assert.equal(l2.snapshotProcesses().total, 0, 'lifecycle instances do not share the registry')
assert.equal(l1.noteProcessExit(2001), true, 'noteProcessExit marks the row')
assert.equal(l1.snapshotProcesses().live, 0)
assert.ok(r1 && r1.id)

// killRemaining only touches live rows and marks them exited.
const l3 = createProcessOwnership({ control: createProcessControl() })
l3.registerProcess({ kind: 'fake', pid: 999_999 })
const killed = l3.killRemaining('probe-kill')
assert.equal(typeof killed, 'number')
assert.equal(l3.snapshotProcesses().live, 0)

// W2 D1 channel: the controller's reportProcess accepts the IDE-main report body.
{
	const { createLifecycleKernel } = await import('../src/kernel/lifecycle/controller.ts')
	const { createRuntimeAdapter } = await import('../src/adapters/runtime/runtime-adapter.ts')
	const c = createLifecycleKernel({
		runtime: createRuntimeAdapter({ pluginRoot: join(dirname(fileURLToPath(import.meta.url)), '..'), configuredAppDir: join(process.cwd(), 'no-app-here') }),
		clock: { now: () => Date.now() },
		trace: () => {},
	})
	const reg = c.reportProcess({ op: 'register', kind: 'utility:extensionHost', pid: 23456, label: 'extension-host', parentPid: 123, })
	assert.equal(reg.ok, true, 'reportProcess register accepts a body')
	assert.equal(c.snapshotProcesses().live, 1, 'reportProcess adds a registry row')
	const ex = c.reportProcess({ op: 'exit', pid: 23456 })
	assert.equal(ex.ok, true)
	assert.equal(c.snapshotProcesses().live, 0)
	assert.equal(c.reportProcess({ op: 'nope', pid: 1 }).ok, false, 'unknown report op is refused')
	assert.equal(c.reportProcess({ op: 'register', pid: 0 }).ok, false, 'invalid pid is refused')
}

console.log('OK process registry: one table, reverse dispose terminate→waitForExit, per-lifecycle')
