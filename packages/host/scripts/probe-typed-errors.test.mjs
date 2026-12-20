#!/usr/bin/env node
/**
 * H21=A — typed error + policy by code + reportProcess discriminated union gate.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DshIdeError, isDshIdeError } from '../src/kernel/errors.ts'
import { classifyInboxError } from '../src/kernel/capability/policy.ts'

const here = dirname(fileURLToPath(import.meta.url))

// ---- typed error: code-bearing Error subclass ----
{
	const e = new DshIdeError('inbox.timeout', 'boom')
	assert.ok(e instanceof Error, 'DshIdeError extends Error')
	assert.equal(e.code, 'inbox.timeout', 'typed error carries code')
	assert.equal(e.name, 'DshIdeError')
	assert.equal(isDshIdeError(e), true)
	assert.equal(isDshIdeError(new Error('x')), false)
}

// ---- policy.ts classifies by CODE (not message text) ----
{
	assert.equal(classifyInboxError(new DshIdeError('inbox.no-taker', 'anything')), 'surface-unavailable')
	assert.equal(classifyInboxError(new DshIdeError('inbox.disposed', 'anything')), 'surface-unavailable')
	assert.equal(classifyInboxError(new DshIdeError('inbox.cancelled', 'anything')), 'cancelled')
	assert.equal(classifyInboxError(new DshIdeError('inbox.timeout', 'anything')), 'timeout')
	assert.equal(classifyInboxError(new DshIdeError('inbox.queue-full', 'anything')), 'degraded')
	assert.equal(classifyInboxError(new DshIdeError('inbox.weird', 'anything')), 'internal')
	assert.equal(classifyInboxError(new Error('random failure')), 'internal')
}

// ---- the DSH-style verify-typed-errors mechanical gate is green ----
{
	const gate = join(here, '..', '..', '..', 'scripts', 'verify-typed-errors.mjs')
	const r = spawnSync(process.execPath, [gate], { encoding: 'utf8' })
	assert.equal(r.status, 0, 'verify-typed-errors gate passes: ' + (r.stderr || '').slice(0, 500))
	assert.match(r.stdout, /verify-typed-errors: OK/)
}

// ---- reportProcess discriminated union: field/return shapes frozen ----
{
	const { createLifecycleKernel } = await import('../src/kernel/lifecycle/controller.ts')
	const { createRuntimeAdapter } = await import('../src/adapters/runtime/runtime-adapter.ts')
	const k = createLifecycleKernel({
		runtime: createRuntimeAdapter({ pluginRoot: join(here, '..'), configuredAppDir: join(process.cwd(), 'no-app-here') }),
		clock: { now: () => Date.now() },
		trace: () => {},
	})
	const reg = k.reportProcess({ op: 'register', kind: 'utility:extensionHost', pid: 34567, label: 'x', parentPid: 1 })
	assert.equal(reg.ok, true); assert.equal(reg.op, 'register'); assert.equal(typeof reg.id, 'string')
	assert.deepEqual(Object.keys(reg).sort(), ['id', 'live', 'ok', 'op'])
	const ex = k.reportProcess({ op: 'exit', pid: 34567 })
	assert.equal(ex.ok, true); assert.equal(ex.op, 'exit')
	assert.deepEqual(Object.keys(ex).sort(), ['live', 'marked', 'ok', 'op', 'pid'])
	const bad = k.reportProcess({ op: 'nope', pid: 1 })
	assert.equal(bad.ok, false); assert.deepEqual(Object.keys(bad).sort(), ['error', 'ok'])
	k.teardown('typed-errors-dispose')
}

console.log('OK typed errors: DshIdeError code, policy by code, verify-typed-errors gate, reportProcess union')
