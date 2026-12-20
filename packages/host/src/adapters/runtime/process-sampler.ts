/**
 * W4.1 Runtime adapter — on-demand RSS / handle sampling (W2.5 Q49③).
 * Split from packages/host/src/kernel/process/ledger.ts: sampling is Runtime implementation (port ProcessSamplerPort).
 * No daemon: a short-lived Windows PowerShell query or /proc read on POSIX.
 */
import { readFile } from 'node:fs/promises'
import type { ProcessRegistryRecord } from '../../kernel/process/registry.ts'
import { diffProcessLedger, RESOURCE_LEDGER_WATERMARKS } from '../../kernel/process/ledger.ts'
import * as nativeBinding from '../native/index.ts'
import { snapshotProcessTree } from '../native/control.ts'

export interface ProcessResourceSample {
	pid: number
	rssBytes: number | null
	handles: number | null
}

export interface ProcessSampleBatch {
	at: number
	samples: ProcessResourceSample[]
	error?: string
}

function queryWindows(pids: number[]): Promise<ProcessSampleBatch> {
	// R1/H6: Rust sampler via napi (sysinfo RSS + Win32 GetProcessHandleCount) — no PowerShell child.
	try {
		const batch = nativeBinding.loadNative(nativeBinding.nativePluginRoot()).sampleProcesses(pids)
		return Promise.resolve({
			at: typeof batch.at === 'number' ? Math.trunc(batch.at) : Date.now(),
			samples: pids.map((pid) => {
				const hit = batch.samples.find((s) => s.pid === pid)
				return { pid, rssBytes: hit?.rssBytes ?? null, handles: hit?.handles ?? null }
			}),
		})
	} catch (error) {
		return Promise.resolve({ at: Date.now(), samples: pids.map((pid) => ({ pid, rssBytes: null, handles: null })), error: String((error as Error)?.message ?? error) })
	}
}

async function queryPosix(pids: number[]): Promise<ProcessSampleBatch> {
	const at = Date.now()
	const samples: ProcessResourceSample[] = []
	for (const pid of pids) {
		let rssBytes: number | null = null
		let handles: number | null = null
		try {
			const status = await readFile(`/proc/${pid}/status`, 'utf8')
			const m = /VmRSS:\s+(\d+)\s+kB/.exec(status)
			if (m) rssBytes = Number(m[1]) * 1024
			const fds = await readFile(`/proc/${pid}/fd`, 'utf8').catch(() => '')
			handles = fds.split('\n').filter(Boolean).length
		} catch { /* process gone */ }
		samples.push({ pid, rssBytes, handles })
	}
	return { at, samples }
}

/** On-demand sampling of RSS / handle count for the given pids. No daemon. */
export async function sampleProcessUsage(pids: number[]): Promise<ProcessSampleBatch> {
	const unique = [...new Set(pids.filter((p) => Number.isInteger(p) && p > 0))]
	if (unique.length === 0) return { at: Date.now(), samples: [] }
	if (process.platform === 'win32') return queryWindows(unique)
	return queryPosix(unique)
}

/** Sample every live registry row and attach it to a diff (the snapshot form). */
export async function snapshotResourceLedger(entries: readonly ProcessRegistryRecord[]) {
	const livePids = entries.filter((row) => row.state === 'live').map((row) => row.pid)
	const sample = await sampleProcessUsage(livePids)
	// H22 step 2: merge the C live tree (pid/ppid/name/memory/commandLine) with the Rust
	// sampler numeric metrics (RSS/handles) by pid — both surfaces participate.
	const treeRows: Array<{ pid: number; ppid: number; name: string; memory?: number; commandLine?: string }> = []
	for (const pid of livePids) {
		const rows = await snapshotProcessTree(pid)
		for (const row of rows) {
			if (!treeRows.some((existing) => existing.pid === row.pid)) treeRows.push(row)
		}
	}
	const samples = sample.samples.map((row) => {
		const observed = treeRows.find((t) => t.pid === row.pid)
		return observed === undefined
			? row
			: { ...row, ppid: observed.ppid, name: observed.name, memory: observed.memory, commandLine: observed.commandLine }
	})
	return {
		diff: diffProcessLedger(entries),
		samples,
		sampledAt: sample.at,
		watermarks: RESOURCE_LEDGER_WATERMARKS,
		...(sample.error ? { sampleError: sample.error } : {}),
	}
}
