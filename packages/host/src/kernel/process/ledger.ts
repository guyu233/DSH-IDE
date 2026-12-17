/**
 * W4.1 M2 — process ledger diff (pure; no IO). Split from packages/host/src/kernel/process/ledger.ts (W2.5 Q49③).
 *
 * Watermarks: deliberately EMPTY until measured (docs/README.md 写作要求 3).
 */
import { getProcessManifest, type ProcessManifestEntry } from './manifest.ts'
import type { ProcessRegistryRecord } from './registry.ts'

export interface ProcessLedgerAnomaly {
	code: 'manifest-external' | 'over-expected' | 'missing-eager' | 'leak'
	kind: string
	pid?: number
	detail: string
}

export interface ProcessLedgerDiff {
	at: number
	ok: boolean
	live: number
	declaredKinds: number
	anomalies: ProcessLedgerAnomaly[]
	byKind: Record<string, { expected: number | null; live: number; ok: boolean }>
}

/**
 * Config slot — intentionally all-null until real measurements land.
 * Do not write guessed thresholds here (docs/README.md 写作要求 3).
 */
export const RESOURCE_LEDGER_WATERMARKS: {
	softRssBytes: number | null
	hardRssBytes: number | null
	note: string
} = {
	softRssBytes: null,
	hardRssBytes: null,
	note: 'unmeasured — fill only from a real sample (07 record §资源账)',
}

function manifestByKind(manifest: readonly ProcessManifestEntry[]): Map<string, ProcessManifestEntry> {
	const out = new Map<string, ProcessManifestEntry>()
	for (const entry of manifest) out.set(entry.kind, entry)
	return out
}

/**
 * Compare one runtime registry snapshot against the static manifest.
 * @param entries registry rows (snapshotProcesses().entries)
 * @param opts.shutdownDone when a successful shutdown is known, any live row is a leak.
 */
export function diffProcessLedger(
	entries: readonly ProcessRegistryRecord[],
	opts: { shutdownDone?: boolean; manifest?: readonly ProcessManifestEntry[] } = {},
): ProcessLedgerDiff {
	const manifest = opts.manifest ?? getProcessManifest()
	const byKindDef = manifestByKind(manifest)
	const live = entries.filter((row) => row.state === 'live')
	const anomalies: ProcessLedgerAnomaly[] = []

	const counts = new Map<string, number>()
	for (const row of live) counts.set(row.kind, (counts.get(row.kind) ?? 0) + 1)

	for (const row of live) {
		if (!byKindDef.has(row.kind)) {
			anomalies.push({ code: 'manifest-external', kind: row.kind, pid: row.pid, detail: 'live process kind is not declared in the manifest' })
		}
	}

	const byKind: Record<string, { expected: number | null; live: number; ok: boolean }> = {}
	for (const def of manifest) {
		const liveCount = counts.get(def.kind) ?? 0
		byKind[def.kind] = { expected: def.expected, live: liveCount, ok: true }
		if (def.observable === 'registry' && def.expected !== null && liveCount > def.expected) {
			byKind[def.kind].ok = false
			anomalies.push({ code: 'over-expected', kind: def.kind, detail: `live ${liveCount} > expected ${def.expected}` })
		}
		if (def.observable === 'registry' && def.expected !== null && def.condition === 'eager' && liveCount < def.expected) {
			byKind[def.kind].ok = false
			anomalies.push({ code: 'missing-eager', kind: def.kind, detail: `eager expected ${def.expected}, live ${liveCount}` })
		}
	}

	if (opts.shutdownDone === true && live.length > 0) {
		for (const row of live) anomalies.push({ code: 'leak', kind: row.kind, pid: row.pid, detail: 'shutdown done but row is still live' })
	}

	return {
		at: Date.now(),
		ok: anomalies.length === 0,
		live: live.length,
		declaredKinds: manifest.length,
		anomalies,
		byKind,
	}
}
