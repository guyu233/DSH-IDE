#!/usr/bin/env node
/**
 * H24 opt-in: isolated real Host kernel run (install → start → close → teardown)
 * writing the real trace into the isolated DSH_HOME, then reconciling with
 * probe-resource-live.mjs (manifest ↔ live). NOT in dsh:quality.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const argIdx = process.argv.indexOf('--record-dir')
const recordDir = argIdx >= 0 ? process.argv[argIdx + 1] : join(pluginRoot, '..', '..', '..', 'scripts', '.real-host-out')
mkdirSync(recordDir, { recursive: true })

const iso = mkdtempSync(join(tmpdir(), 'dsh-real-kernel-'))
process.env.LOCALAPPDATA = iso
process.env.DSH_HOME = join(iso, 'dsh-home')
process.env.DSH_DESKTOP_DSH_DIR = 'C:\\Users\\xiaow\\AppData\\Local\\Programs\\DeepSeek Harness'
delete process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR

const { createRuntimeAdapter } = await import('../src/adapters/runtime/runtime-adapter.ts')
const { createKernel } = await import('../src/kernel/create.ts')
const { trace } = await import('../src/shared/trace.ts')

const runtime = createRuntimeAdapter({ pluginRoot, configuredAppDir: join(pluginRoot, 'app') })
const kernel = createKernel({ runtime, clock: { now: () => Date.now() }, trace })
const record = { at: new Date().toISOString(), iso, steps: {}, ok: false }

const installed = await kernel.install('real-host')
record.steps.install = { ok: installed.ok, error: installed.error ?? null }
if (installed.ok) {
	const started = await kernel.start('real-host', {})
	record.steps.start = { ok: started.ok, pid: started.pid, kind: started.kind, error: started.error ?? null }
	const snapshot = await kernel.snapshotResourceLedger()
	record.steps.snapshot = {
		live: snapshot.diff.live,
		ok: snapshot.diff.ok,
		samples: snapshot.samples.map((row) => ({ pid: row.pid, rssBytes: row.rssBytes, handles: row.handles, name: row.name ?? null, memory: row.memory ?? null })),
		anomalies: snapshot.diff.anomalies,
	}
	const pid = started.pid
	if (typeof pid === 'number') {
		// Graceful close through the same native path the ladder uses, then observe.
		const { closeWindowsForPid, waitForExitNative } = await import('../src/adapters/native/control.ts')
		const windows = closeWindowsForPid(pid)
		const exited = await waitForExitNative(pid)
		record.steps.close = { windowsSignaled: windows, waitForExit: exited, aliveAfter: runtime.process.isAlive(pid) }
	}
	const teardown = await kernel.teardown('real-host')
	record.steps.teardown = { done: teardown.done, stages: teardown.stages.map((s) => s.stage), totalMs: teardown.totalMs }
	const ledger = kernel.getResourceLedger(true)
	record.steps.ledgerAfterShutdown = { ok: ledger.ok, live: ledger.live, anomalies: ledger.anomalies }
}
record.ok = record.steps.install?.ok === true && record.steps.teardown?.done === true && record.steps.ledgerAfterShutdown?.live === 0
writeFileSync(join(recordDir, 'kernel-run-evidence.json'), JSON.stringify(record, null, 2) + '\n', 'utf8')
console.log(JSON.stringify(record, null, 2))
process.exit(record.ok ? 0 : 1)
