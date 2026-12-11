#!/usr/bin/env node
/**
 * W3-REV / V3-10 double-instance characterization for launch/lifecycle.mjs.
 *
 * One Node process, one imported module instance (the real HMR/Cordis shape).
 * Two orderings are exercised, because the module keeps ONE active handler and
 * ONE shared listener array for all "instances":
 *
 *   Check 1 (task's literal ordering): A install -> B install -> fire ->
 *            A dispose -> fire.  Isolated instances would let both handlers
 *            fire at every point; the shared module lets B overwrite A.
 *   Check 2 (reverse disposer ordering): C install -> D install -> D dispose
 *            -> fire.  Isolated instances would leave C alive; the shared
 *            module's removeProcessHooks() clears C's listener as well.
 *
 * Exit 0 = no cross-instance interference.
 * Exit 1 = interference found (valid evidence, not a harness failure).
 */
import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const tmpRoot = realpathSync.native(tmpdir())
const fixture = realpathSync.native(mkdtempSync(join(tmpRoot, 'w3-rev-double-instance-')))
function assertOwnTempRoot(dir) {
	const rel = relative(tmpRoot, dir)
	assert.ok(rel !== '' && !rel.startsWith('..') && !/^[A-Za-z]:/.test(rel), 'refusing non-temp root: ' + dir)
}
assertOwnTempRoot(fixture)

const savedEnv = { DSH_HOME: process.env.DSH_HOME }
process.env.DSH_HOME = join(fixture, 'dsh-home')

const signals = ['exit', 'SIGINT', 'SIGTERM']
const before = Object.fromEntries(signals.map((sig) => [sig, process.listenerCount(sig)]))
const baseListeners = Object.fromEntries(signals.map((sig) => [sig, new Set(process.listeners(sig))]))
const counts = () => Object.fromEntries(signals.map((sig) => [sig, process.listenerCount(sig)]))
const fireExit = () => { for (const listener of process.listeners('exit')) listener('exit') }

let outcome = 'PASS'
const failures = []

try {
	const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const moduleUrl = pathToFileURL(join(repoRoot, 'dsh-ide-plugin', 'launch', 'lifecycle.mjs')).href
	const lifecycle = await import(moduleUrl)
	assert.equal(typeof lifecycle.installHostExitHooks, 'function', 'lifecycle must export installHostExitHooks')

	// ---- Check 1: A install -> B install -> fire -> A dispose -> fire --------
	const calls1 = []
	const hA = (signal) => calls1.push(`A:${signal}`)
	const hB = (signal) => calls1.push(`B:${signal}`)
	const disposeA = lifecycle.installHostExitHooks(hA)
	const afterA = counts()
	const disposeB = lifecycle.installHostExitHooks(hB)
	const afterB = counts()
	for (const sig of signals) {
		assert.equal(afterA[sig], before[sig] + 1, `${sig}: A must install exactly one hook`)
		assert.equal(afterB[sig], before[sig] + 1, `${sig}: B must not add a second module-level hook`)
	}
	fireExit()
	const bothAliveBeforeDispose = calls1.includes('A:exit') && calls1.includes('B:exit')
	calls1.length = 0
	disposeA()
	const afterDisposeA = counts()
	fireExit()
	const bAliveAfterADispose = calls1.includes('B:exit')
	console.log(`check1 counts before=${JSON.stringify(before)} afterA=${JSON.stringify(afterA)} afterB=${JSON.stringify(afterB)} afterDisposeA=${JSON.stringify(afterDisposeA)}`)
	if (!bothAliveBeforeDispose) failures.push('A handler lost when B installed (module-level activeExitHandler overwritten, lifecycle.mjs:119)')
	if (!bAliveAfterADispose) failures.push("A's disposer removed B's shared listener")
	// B's disposer resets the module when B is the active handler.
	disposeB()

	// ---- Check 2: C install -> D install -> D dispose -> fire --------------
	assert.equal(counts().exit, before.exit, 'check2 must start from baseline listeners')
	const calls2 = []
	const hC = (signal) => calls2.push(`C:${signal}`)
	const hD = (signal) => calls2.push(`D:${signal}`)
	const disposeC = lifecycle.installHostExitHooks(hC)
	const disposeD = lifecycle.installHostExitHooks(hD)
	disposeD()
	const afterDisposeD = counts()
	fireExit()
	const cAliveAfterDDispose = calls2.includes('C:exit')
	console.log(`check2 counts afterDDispose=${JSON.stringify(afterDisposeD)} CAliveAfterDDispose=${cAliveAfterDDispose}`)
	if (!cAliveAfterDDispose) failures.push("D's disposer removed C's listener (removeProcessHooks clears installedListeners, lifecycle.mjs:165-174)")
	disposeC()

	if (failures.length > 0) outcome = 'FAIL'
} catch (error) {
	outcome = 'FAIL'
	failures.push(error instanceof Error ? `${error.name}: ${error.message}` : String(error))
} finally {
	// Restore only listeners installed after baseline by this harness/module.
	for (const sig of signals) {
		for (const listener of process.listeners(sig)) {
			if (process.listenerCount(sig) <= before[sig]) break
			if (!baseListeners[sig].has(listener)) process.removeListener(sig, listener)
		}
	}
	if (savedEnv.DSH_HOME === undefined) delete process.env.DSH_HOME
	else process.env.DSH_HOME = savedEnv.DSH_HOME
	assertOwnTempRoot(fixture)
	rmSync(fixture, { recursive: true, force: true })
}

if (outcome === 'FAIL') {
	console.log(`DOUBLE-INSTANCE: FAIL ${failures.join(' | ')}`)
	console.log('ROOT-CAUSE: dsh-ide-plugin/launch/lifecycle.mjs:21-26 (module-level state), :119-126 (second install only overwrites activeExitHandler), :155-158 (disposer keys removal off shared activeExitHandler), :165-174 (removeProcessHooks clears all listeners + hooksInstalled)')
	process.exitCode = 1
} else {
	console.log('DOUBLE-INSTANCE: PASS')
	process.exitCode = 0
}
