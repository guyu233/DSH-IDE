#!/usr/bin/env node
/**
 * H8=A / H10=A — resource-ledger deterministic gate (offline hard gate).
 *
 * Covers the REAL diffProcessLedger / PROCESS_MANIFEST / kind list / post-close
 * leak verdict: the ledger diff, the manifest declaration and the registry all
 * come from product modules (no fake data stubs).
 *
 * The deterministic metrics are the hard gate: manifest↔live reconciliation,
 * manifest-external processes = 0, post-close leak = 0, kind list complete.
 * RSS / handle / slope thresholds stay a --record slot only: WATERMARKS remain
 * unmeasured (null) and never gate.
 */
import assert from 'node:assert/strict'
import {
	PROCESS_MANIFEST,
	getProcessManifest,
	manifestKindSet,
} from '../src/kernel/process/manifest.ts'
import { diffProcessLedger, RESOURCE_LEDGER_WATERMARKS } from '../src/kernel/process/ledger.ts'
import { createProcessRegistry } from '../src/kernel/process/registry.ts'

// ── 1. kind list completeness (PROCESS_MANIFEST kind清单) ───────────
const kinds = manifestKindSet()
assert.ok(kinds instanceof Set && kinds.size >= 9, 'kind list declares the manifest floor')
const REQUIRED_KINDS = [
	'ide-main', 'renderer', 'gpu', 'chromium-network',
	'utility:extensionHost', 'utility:shared-process', 'utility:ptyHost',
	'utility:fileWatcher', 'debug-adapter',
]
for (const kind of REQUIRED_KINDS) assert.ok(kinds.has(kind), 'kind list covers ' + kind)

for (const entry of PROCESS_MANIFEST) {
	assert.equal(typeof entry.kind, 'string')
	assert.ok(entry.kind.length > 0, 'kind name non-empty')
	assert.ok(['eager', 'ondemand', 'extension-triggered'].includes(entry.condition), 'condition is one of three')
	assert.ok(['registry', 'os-only'].includes(entry.observable), 'observable is registry or os-only')
	// AO-17 P2 batch 40: the manifest type is `number | null` (null = open-ended, e.g. the LSH pool bounded at runtime by lsh.maxServers). Only non-eager kinds may be open-ended so the eager floor stays numeric.
	assert.ok(entry.expected === null || typeof entry.expected === 'number', 'expected is numeric or null (open-ended)')
	if (entry.expected === null) assert.notEqual(entry.condition, 'eager', 'only non-eager kinds may be open-ended: ' + entry.kind)
	assert.equal(typeof entry.allowIdle, 'boolean')
}
const seen = new Set()
for (const entry of PROCESS_MANIFEST) {
	assert.ok(!seen.has(entry.kind), 'duplicate manifest kind: ' + entry.kind)
	seen.add(entry.kind)
}
assert.equal(getProcessManifest().length, PROCESS_MANIFEST.length, 'getProcessManifest returns the declaration')

// ── 2. manifest↔live reconciliation / manifest-external = 0 ─────────
// Use the REAL registry: a steady-state floor window (ide-main + extensionHost + fileWatcher).
const reg = createProcessRegistry()
const liveRow = (kind, pid) => reg.register({ kind, pid, label: kind, source: 'probe' })
liveRow('ide-main', 11)
liveRow('utility:extensionHost', 22)
liveRow('utility:fileWatcher', 33)
const snap = reg.snapshot()
assert.equal(snap.live, 3)

const clean = diffProcessLedger(snap.entries)
assert.equal(clean.ok, true, 'steady-state floor reconciles (manifest↔live): no anomaly')
assert.equal(clean.anomalies.filter((a) => a.code === 'manifest-external').length, 0, 'manifest外进程=0 at steady state')
assert.equal(clean.declaredKinds, PROCESS_MANIFEST.length)
assert.equal(clean.live, 3)

// A registry row that is not in the manifest → manifest-external, diff not ok.
const rogue = reg.register({ kind: 'utility:rogue', pid: 44, label: 'rogue', source: 'probe' })
const rogueDiff = diffProcessLedger(reg.snapshot().entries)
assert.equal(rogueDiff.ok, false, 'manifest-external live row must fail the gate')
assert.ok(rogueDiff.anomalies.some((a) => a.code === 'manifest-external' && a.kind === 'utility:rogue' && a.pid === 44))
assert.ok(rogueDiff.anomalies.some((a) => a.code === 'manifest-external'))
reg.noteExitById(rogue.id)

// ── 3. post-close leak verdict (关窗后 leak 判定) ────────────────────
// After a successful shutdown every row is exited -> shutdownDone diff is clean, leak=0.
const afterClose = reg.snapshot()
assert.equal(afterClose.live, 3, 'precondition: rows still live before the close verdict')
const leakVerdict = diffProcessLedger(afterClose.entries, { shutdownDone: true })
const leaks = leakVerdict.anomalies.filter((a) => a.code === 'leak')
assert.ok(leaks.length > 0, 'shutdown done + live row → leak anomaly (关窗泄漏判定)')
assert.equal(leakVerdict.ok, false)

for (const row of afterClose.entries.filter((r) => r.state === 'live')) reg.noteExit(row.pid)
const closed = diffProcessLedger(reg.snapshot().entries, { shutdownDone: true })
assert.equal(closed.live, 0, '关窗后 live 行数 = 0')
assert.equal(closed.anomalies.filter((a) => a.code === 'leak').length, 0, 'shutdown done + all exited → leak=0')
assert.equal(closed.anomalies.filter((a) => a.code === 'manifest-external').length, 0, 'manifest外进程=0 after close')

// ── 4. missing-eager / over-expected remain deterministic anomalies ──────
const missing = diffProcessLedger([{ id: 'x', kind: 'ide-main', pid: 1, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null }])
assert.ok(missing.anomalies.some((a) => a.code === 'missing-eager'), 'missing eager row is an anomaly')
const over = diffProcessLedger([
	{ id: 'a', kind: 'ide-main', pid: 1, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
	{ id: 'b', kind: 'utility:extensionHost', pid: 2, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
	{ id: 'c', kind: 'utility:extensionHost', pid: 3, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
	{ id: 'd', kind: 'utility:fileWatcher', pid: 4, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
])
assert.ok(over.anomalies.some((a) => a.code === 'over-expected'), 'over expected count is an anomaly')

// ── 5. watermark slot is --record only, not a hard gate ─────────────────
assert.equal(RESOURCE_LEDGER_WATERMARKS.softRssBytes, null, 'RSS soft watermark is an unmeasured slot')
assert.equal(RESOURCE_LEDGER_WATERMARKS.hardRssBytes, null, 'RSS hard watermark is an unmeasured slot')
assert.equal(typeof RESOURCE_LEDGER_WATERMARKS.note, 'string')

console.log('OK resource gates: manifest↔live reconcilable, manifest-external=0, post-close leak=0, kind list complete')

// ── 6. AO-17 P2 batch 40: LSH child processes declared (kind 'lsh') ─────
assert.ok(kinds.has('lsh'), 'the LSH kind reported by dshMainService onProcess is declared in the manifest')
const lshEntry = PROCESS_MANIFEST.find((e) => e.kind === 'lsh')
assert.equal(lshEntry.condition, 'ondemand', 'LSH servers are on-demand (spawned by a windowless request)')
assert.equal(lshEntry.expected, null, 'open-ended: the live count is bounded at runtime by lsh.maxServers, not a fixed floor')
assert.equal(lshEntry.allowIdle, true, 'an idle pooled server may live until the idle reap')
assert.equal(lshEntry.observable, 'registry', 'reported through /dsh-ide/ide/process into the fiber registry')
const baseRows = [
	{ id: 'a', kind: 'ide-main', pid: 1, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
	{ id: 'b', kind: 'utility:extensionHost', pid: 2, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
	{ id: 'c', kind: 'utility:fileWatcher', pid: 3, label: '', parentPid: null, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null },
]
const lshRow = (pid) => ({ id: 'l' + pid, kind: 'lsh', pid, label: 'lsh:json', parentPid: 1, source: 'probe', state: 'live', registeredAt: 1, exitedAt: null })
const zeroLsh = diffProcessLedger(baseRows)
assert.equal(zeroLsh.ok, true, 'steady state without LSH rows stays clean')
assert.equal(zeroLsh.byKind.lsh.live, 0)
const twoLsh = diffProcessLedger([...baseRows, lshRow(21), lshRow(22)])
assert.equal(twoLsh.ok, true, 'two active LSH servers (default lsh.maxServers=2) are a declared, non-anomalous state: ' + JSON.stringify(twoLsh.anomalies))
assert.equal(twoLsh.anomalies.filter((a) => a.code === 'manifest-external').length, 0, 'no manifest-external for the lsh kind')
assert.equal(twoLsh.anomalies.filter((a) => a.code === 'over-expected').length, 0, 'expected null → open-ended, no over-expected anomaly')
assert.equal(twoLsh.byKind.lsh.live, 2)
const leakedLsh = diffProcessLedger([...baseRows, lshRow(23)], { shutdownDone: true })
assert.ok(leakedLsh.anomalies.some((a) => a.code === 'leak' && a.kind === 'lsh'), 'a live LSH row after shutdown is still a leak')
console.log('OK ao17-p2 batch40 manifest: lsh kind declared (ondemand, expected null open-ended, allowIdle true, registry); 2 live LSH rows reconcile clean; leak after shutdown still detected')

