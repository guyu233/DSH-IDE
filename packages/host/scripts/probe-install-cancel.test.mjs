#!/usr/bin/env node
/**
 * Install cancellation (D10): plugin unload during apply-time install must not
 * leave a ready stamp. `installPrepare` takes an AbortSignal and refuses to
 * write the stamp once aborted; the controller aborts it from `teardown()`.
 *
 * Runtime half: an already-aborted signal returns `ok:false` before any
 * discovery/materialize work and writes no stamp under an isolated DSH_HOME.
 * Static half pins that the controller actually hands its own signal down.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fixture = mkdtempSync(join(tmpdir(), 'dsh-ide-install-cancel-'))
const saved = { DSH_HOME: process.env.DSH_HOME, LOCALAPPDATA: process.env.LOCALAPPDATA }
process.env.DSH_HOME = join(fixture, 'dsh-home')
process.env.LOCALAPPDATA = join(fixture, 'localappdata')

try {
	const { installPrepare } = await import('../src/adapters/runtime/install-prepare.ts')
	const controller = new AbortController()
	controller.abort()
	const outcome = await installPrepare({
		pluginRoot: root,
		appDir: join(fixture, 'app'),
		signal: controller.signal,
	})
	assert.equal(outcome.ok, false, 'aborted install must fail')
	assert.match(String(outcome.error), /aborted/, 'aborted install must say why')
	assert.equal(
		existsSync(join(fixture, 'localappdata', 'dsh-ide', 'ready-stamp.json')),
		false,
		'aborted install must not write a ready stamp',
	)

	const install = readFileSync(join(root, 'src/adapters/runtime/install-prepare.ts'), 'utf8')
	assert.match(install, /signal\?: AbortSignal/, 'installPrepare must accept an AbortSignal')
	assert.match(install, /signal\?\.aborted === true/, 'installPrepare must check the signal')
	const controllerSrc = readFileSync(join(root, 'src/kernel/lifecycle/controller.ts'), 'utf8')
	assert.match(controllerSrc, /const installAbort = new AbortController\(\)/, 'controller owns one install abort')
	assert.match(controllerSrc, /installAbort\.abort\(\)/, 'teardown must abort the in-flight install')
	assert.equal(
		(controllerSrc.match(/signal: installAbort\.signal/g) ?? []).length,
		1,
		'apply-time install must pass the abort signal',
	)

	console.log('OK install cancellation: aborted install writes no ready stamp; teardown aborts it')
} finally {
	rmSync(fixture, { recursive: true, force: true })
	if (saved.DSH_HOME === undefined) delete process.env.DSH_HOME
	else process.env.DSH_HOME = saved.DSH_HOME
	if (saved.LOCALAPPDATA === undefined) delete process.env.LOCALAPPDATA
	else process.env.LOCALAPPDATA = saved.LOCALAPPDATA
}
