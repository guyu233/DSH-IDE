/**
 * W4.1 Runtime adapter — on-demand RSS / handle sampling (W2.5 Q49③).
 * Split from packages/host/src/kernel/process/ledger.ts: sampling is Runtime implementation (port ProcessSamplerPort).
 * No daemon: a short-lived Windows PowerShell query or /proc read on POSIX.
 */
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import type { ProcessRegistryRecord } from '../../kernel/process/registry.ts'
import { diffProcessLedger, RESOURCE_LEDGER_WATERMARKS } from '../../kernel/process/ledger.ts'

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
	const list = pids.join(',')
	// Short-lived: one PowerShell invocation per sample call, exits immediately.
	const script = `$ids = @(${list}); Get-Process -Id $ids -ErrorAction SilentlyContinue | ForEach-Object { "{0} {1} {2}" -f $_.Id, $_.WorkingSet64, $_.HandleCount }`
	return new Promise((resolve) => {
		execFile('powershell', ['-NoProfile', '-Command', script], { timeout: 10_000, windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout) => {
			const at = Date.now()
			if (error) return resolve({ at, samples: pids.map((pid) => ({ pid, rssBytes: null, handles: null })), error: String(error?.message ?? error) })
			const samples: ProcessResourceSample[] = pids.map((pid) => ({ pid, rssBytes: null, handles: null }))
			for (const line of String(stdout).split(/\r?\n/)) {
				const parts = line.trim().split(/\s+/)
				if (parts.length < 3) continue
				const pid = Number(parts[0])
				const s = samples.find((x) => x.pid === pid)
				if (!s) continue
				s.rssBytes = Number(parts[1]) || null
				s.handles = Number(parts[2]) || null
			}
			resolve({ at, samples })
		})
	})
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
	return {
		diff: diffProcessLedger(entries),
		samples: sample.samples,
		sampledAt: sample.at,
		watermarks: RESOURCE_LEDGER_WATERMARKS,
		...(sample.error ? { sampleError: sample.error } : {}),
	}
}
