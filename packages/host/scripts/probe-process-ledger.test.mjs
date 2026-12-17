#!/usr/bin/env node
/**
 * W2.5 Q49③ host resource ledger probe: static manifest ↔ runtime registry diff
 * (anomaly / leak classes) and on-demand sampling contract (no daemon).
 */
import assert from 'node:assert/strict'
import { PROCESS_MANIFEST, getProcessManifest, manifestKindSet } from '../src/kernel/process/manifest.ts'
import { diffProcessLedger, RESOURCE_LEDGER_WATERMARKS } from '../src/kernel/process/ledger.ts'
import { sampleProcessUsage } from '../src/adapters/runtime/process-sampler.ts'

// The manifest declares the W2.5 floor and the on-demand set.
const kinds = manifestKindSet()
for (const kind of ['ide-main', 'renderer', 'utility:extensionHost', 'utility:shared-process', 'utility:ptyHost', 'utility:fileWatcher', 'debug-adapter']) {
	assert.ok(kinds.has(kind), 'manifest must cover ' + kind)
}
const shared = PROCESS_MANIFEST.find(e => e.kind === 'utility:shared-process')
assert.equal(shared.condition, 'ondemand', 'shared-process is on-demand after W2.5')
assert.equal(shared.expected, 0)
const eh = PROCESS_MANIFEST.find(e => e.kind === 'utility:extensionHost')
assert.equal(eh.condition, 'eager')
assert.equal(eh.expected, 1)
// W2.5 closure measured: a folder window always has one file watcher at steady state.
const fw = PROCESS_MANIFEST.find(e => e.kind === 'utility:fileWatcher')
assert.equal(fw.condition, 'eager')
assert.equal(fw.expected, 1)

const row = (kind, pid, state = 'live') => ({ id: 'p' + pid, kind, pid, label: '', parentPid: null, source: 'probe', state, registeredAt: 1, exitedAt: state === 'exited' ? 2 : null })

// Steady state: ide-main + extensionHost + fileWatcher live -> clean.
let d = diffProcessLedger([row('ide-main', 1), row('utility:extensionHost', 2), row('utility:fileWatcher', 3)])
assert.equal(d.ok, true, 'steady-state floor reconciles')
assert.equal(d.live, 3)

// Manifest-external live process -> anomaly.
d = diffProcessLedger([row('ide-main', 1), row('utility:extensionHost', 2), row('utility:fileWatcher', 3), row('utility:rogue', 4)])
assert.equal(d.ok, false)
assert.ok(d.anomalies.some(a => a.code === 'manifest-external' && a.kind === 'utility:rogue'))

// Over expected count -> anomaly.
d = diffProcessLedger([row('ide-main', 1), row('utility:extensionHost', 2), row('utility:extensionHost', 3), row('utility:fileWatcher', 4)])
assert.ok(d.anomalies.some(a => a.code === 'over-expected' && a.kind === 'utility:extensionHost'))

// Missing eager -> anomaly.
d = diffProcessLedger([row('ide-main', 1)])
assert.ok(d.anomalies.some(a => a.code === 'missing-eager' && a.kind === 'utility:extensionHost'))

// Shutdown done but live row -> leak.
d = diffProcessLedger([row('ide-main', 1)], { shutdownDone: true })
assert.ok(d.anomalies.some(a => a.code === 'leak'))

// Watermarks are a config slot, not guessed constants.
assert.equal(RESOURCE_LEDGER_WATERMARKS.softRssBytes, null)
assert.equal(RESOURCE_LEDGER_WATERMARKS.hardRssBytes, null)

// On-demand sampling reads our own pid; no daemon survives the call.
const batch = await sampleProcessUsage([process.pid])
assert.equal(batch.samples.length, 1)
assert.equal(batch.samples[0].pid, process.pid)
assert.ok((batch.samples[0].rssBytes ?? 0) > 0, 'rss sampled')
assert.ok((batch.samples[0].handles ?? 0) > 0, 'handle count sampled')

console.log('OK process ledger: manifest ↔ registry diff (anomaly/leak) + on-demand sampling')
