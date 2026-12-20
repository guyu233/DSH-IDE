#!/usr/bin/env node
/**
 * H10=A — opt-in true-device resource-ledger reconciliation (fixed entry).
 *
 * NOT part of the offline dsh:quality line (dsh-probe-plugin skip set).
 * Run on a real Windows host after a full start→close cycle with a live Host
 * trace (DSH_HOME/dsh-ide-trace.log). Reads the H24=B trace lines the process
 * registry writes about register/exit/clear and reconciles against the static
 * PROCESS_MANIFEST:
 *
 *   manifest 外进程数   — kinds seen in the trace that the manifest does not declare
 *   关窗后 live 行数     — rows inferred live at the end (after the last close marker)
 *
 * Usage:
 *   node packages/host/scripts/probe-resource-live.mjs
 *   node packages/host/scripts/probe-resource-live.mjs --record <path.json>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dshHome } from '../src/shared/dsh-home.ts'
import { manifestKindSet } from '../src/kernel/process/manifest.ts'

function argValue(name) {
	const i = process.argv.indexOf(name)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined
}

const tracePath = argValue('--trace') ?? join(dshHome(), 'dsh-ide-trace.log')
const recordPath = argValue('--record')

const record = {
	at: new Date().toISOString(),
	tracePath,
	traceExists: existsSync(tracePath),
	manifestExternalCount: null,
	liveAfterClose: null,
	registered: 0,
	exited: 0,
	cleared: 0,
	ok: null,
	errors: [],
}

if (!record.traceExists) {
	record.errors.push('trace file missing: ' + tracePath)
} else {
	const lines = readFileSync(tracePath, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean)
	const manifest = manifestKindSet()
	const live = new Set()
	const external = new Set()
	let closed = false

	for (const line of lines) {
		let m = /process register id=\S+ kind=(\S+) pid=(\d+)/.exec(line)
		if (m) {
			record.registered += 1
			live.add(m[2])
			if (!manifest.has(m[1])) external.add(m[1])
			continue
		}
		m = /process exit .*pid=(\d+)/.exec(line)
		if (m) {
			record.exited += 1
			live.delete(m[1])
			continue
		}
		if (/process registry clear count=/.test(line)) {
			record.cleared += 1
			live.clear()
			continue
		}
		if (/shutdown done reason=/.test(line) || /teardown reason=/.test(line)) closed = true
		if (closed && /process register /.test(line)) closed = false
	}

	record.manifestExternalCount = external.size
	record.liveAfterClose = live.size
	record.ok = external.size === 0 && live.size === 0
	if (external.size > 0) record.errors.push('manifest-external kinds: ' + [...external].join(','))
	if (live.size > 0) record.errors.push('live rows after close: ' + [...live].join(','))
}

console.log(JSON.stringify(record, null, 2))
if (recordPath) writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n', 'utf8')
process.exit(record.ok === true ? 0 : 1)
