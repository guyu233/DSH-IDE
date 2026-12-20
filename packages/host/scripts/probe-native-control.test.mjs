#!/usr/bin/env node
/**
 * Wave 4 gates — R3 control (Job Object, WM_CLOSE, waitForExit AsyncTask/AbortSignal,
 * IsProcessInJob detached kill), H22 A+C five-step wiring, H23 sync/async split.
 * Offline (no window): spawns a tiny console child to prove the native control
 * plane end-to-end on this Windows host.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')

// ---- structural: Rust control module + JS adapter + five-step wiring ---------
{
	const controlRs = readFileSync(join(pluginRoot, 'native', 'src', 'control.rs'), 'utf8')
	for (const token of ['CreateJobObjectW', 'JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE', 'AssignProcessToJobObject', 'TerminateJobObject', 'IsProcessInJob', 'EnumWindows', 'PostMessageW', 'WM_CLOSE', 'WaitForSingleObject', 'AbortSignal', 'AsyncTask']) {
		assert.ok(controlRs.includes(token), 'control.rs carries ' + token)
	}
	const controlTs = readFileSync(join(pluginRoot, 'src', 'adapters', 'native', 'control.ts'), 'utf8')
	assert.match(controlTs, /export function attachJob/)
	assert.match(controlTs, /export function terminateJob/)
	assert.match(controlTs, /export function closeWindowsForPid/)
	assert.match(controlTs, /export async function waitForExitNative/)
	assert.match(controlTs, /export function snapshotProcessTree/)
	const procControl = readFileSync(join(pluginRoot, 'src', 'adapters', 'runtime', 'process-control.ts'), 'utf8')
	assert.match(procControl, /attachJob/, 'process-control exposes Job attach')
	assert.match(procControl, /observeTree/, 'process-control exposes C observation')
	assert.match(procControl, /terminateJob/, 'force kill uses TerminateJobObject')
	assert.match(procControl, /waitForExitNative/, 'waitForExit uses native AsyncTask')
	const controller = readFileSync(join(pluginRoot, 'src', 'kernel', 'lifecycle', 'controller.ts'), 'utf8')
	assert.match(controller, /attachJob/, 'controller start attaches the Job (H22 step 1)')
	assert.match(controller, /observeTree/, 'controller start records the initial C tree (H22 step 1)')
	const sampler = readFileSync(join(pluginRoot, 'src', 'adapters', 'runtime', 'process-sampler.ts'), 'utf8')
	assert.match(sampler, /snapshotProcessTree/, 'ledger snapshot merges the C tree (H22 step 2)')
}

// ---- functional: native control plane on a real child process ---------------
{
	const { attachJob, isProcessInJob, terminateJob, waitForExitNative, snapshotProcessTree } = await import('../src/adapters/native/control.ts')
	const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore', windowsHide: true })
	const pid = child.pid
	try {
		assert.equal(attachJob(pid), true, 'attachJob succeeds on a live child')
		assert.equal(isProcessInJob(pid), true, 'IsProcessInJob reports true after attach')

		// C observation sees the child tree rooted at pid
		const tree = await snapshotProcessTree(pid)
		assert.ok(tree.some((row) => row.pid === pid), 'C tree includes the root pid')
		assert.ok(tree.some((row) => typeof row.name === 'string' && row.name.length > 0), 'C tree rows carry names')

		// H23: waitForExit resolves false when the AbortSignal aborts first (no event-loop polling)
		const controller = new AbortController()
		const waiting = waitForExitNative(pid, controller.signal)
		setTimeout(() => controller.abort(), 60)
		const aborted = await waiting
		assert.equal(aborted, false, 'waitForExit resolves false on abort')

		// TerminateJobObject kills the whole group
		assert.equal(terminateJob(pid), true, 'terminateJob returns true')
		const exited = await waitForExitNative(pid)
		assert.equal(exited, true, 'waitForExit resolves true after TerminateJobObject')
		const after = await snapshotProcessTree(pid)
		assert.equal(after.length, 0, 'C rescan after kill shows 0 residual')
	} finally {
		try { child.kill() } catch { /* already gone */ }
	}
}

console.log('OK wave4 control: Job Object + WM_CLOSE + waitForExit(AbortSignal) + C tree + five-step wiring')
