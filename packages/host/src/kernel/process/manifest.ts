/**
 * W2.5 Q49③ — the static process manifest for the DSH-IDE process tree.
 *
 * THIS FILE IS THE DECLARATION. The runtime registry (process-registry.ts,
 * W2) is the observation. The ledger diff compares the two:
 *   - a live row whose kind is not declared → anomaly (manifest-external live)
 *   - more live rows of one kind than the expected count → anomaly (over)
 *   - a declared eager row expected to be live is missing → anomaly (missing)
 *   - a row that should have exited (shutdown done) is still live → leak
 *
 * Keep the manifest in the host plugin (loaded with the plugin) — no new
 * process, no new daemon (Q23). Thresholds are NOT constants here: see the
 * `watermarks` slot in process-ledger.ts (stays empty until measured).
 */

export type ProcessCondition = 'eager' | 'ondemand' | 'extension-triggered'

export interface ProcessManifestEntry {
	/** Registry kind produced by the reporters (utility:<type> / debug-adapter / ide-main). */
	kind: string
	/** Human role. */
	role: string
	/** Who spawns it. */
	parent: string
	/** When it is allowed to exist: eager (always at steady state), ondemand, extension-triggered. */
	condition: ProcessCondition
	/** Cleanup ownership: which part of the Q21 ladder owns its termination. */
	owner: string
	/** Whether an idle instance is allowed to remain alive. */
	allowIdle: boolean
	/** Expected steady-state count (null = open-ended, e.g. per-window / per-session). */
	expected: number | null
	/** Who can see this kind: the host fiber registry (reported) or the OS process table only. */
	observable: 'registry' | 'os-only'
	/** Notes / evidence anchor. */
	note?: string
}

/**
 * Declarative floor at W2.5 (measured 2026-12-16, 07 record):
 * main + gpu + Chromium network utility + extensionHost (per window) are the
 * steady-state floor. shared-process is ON-DEMAND after Q49② (was eager before).
 * ptyHost / fileWatcher / debug-adapter are on-demand.
 */
export const PROCESS_MANIFEST: readonly ProcessManifestEntry[] = [
	{ kind: 'ide-main', role: 'IDE Electron main (完整 GUI 主进程)', parent: 'DSH Host plugin fiber (launch)', condition: 'eager', owner: 'lifecycle registry row (createPidHandle)', allowIdle: false, expected: 1, observable: 'registry', note: 'launch.ts → lifecycle.trackIde()' },
	{ kind: 'renderer', role: 'IDE window renderer (Chromium)', parent: 'ide-main', condition: 'eager', owner: 'Chromium / ide-main exit', allowIdle: false, expected: 1, observable: 'os-only', note: 'not reported into the fiber registry (ESM entry has no report hook); manifest-only entry, observed via OS process table' },
	{ kind: 'gpu', role: 'Chromium GPU process', parent: 'ide-main', condition: 'eager', owner: 'Chromium / ide-main exit', allowIdle: false, expected: 1, observable: 'os-only', note: 'Chromium internal, not in fiber registry' },
	{ kind: 'chromium-network', role: 'Chromium network utility', parent: 'ide-main', condition: 'eager', owner: 'Chromium / ide-main exit', allowIdle: false, expected: 1, observable: 'os-only', note: 'Chromium internal, not in fiber registry' },
	{ kind: 'utility:extensionHost', role: 'Extension Host (UtilityProcess)', parent: 'ide-main', condition: 'eager', owner: 'lifecycle dispose (reverse) → kill', allowIdle: false, expected: 1, observable: 'registry', note: 'per window; one window steady state = 1' },
	{ kind: 'utility:shared-process', role: 'Shared process (UtilityProcess)', parent: 'ide-main', condition: 'ondemand', owner: 'lifecycle dispose (reverse) → kill', allowIdle: false, expected: 0, observable: 'registry', note: 'W2.5 Q49②: lazy connect — not started at steady state; first channel call starts it' },
	{ kind: 'utility:ptyHost', role: 'PTY host (UtilityProcess)', parent: 'ide-main', condition: 'ondemand', owner: 'lifecycle dispose (reverse) → kill', allowIdle: false, expected: 0, observable: 'registry', note: 'ptyHostService.ts:53-57 按需' },
	{ kind: 'utility:fileWatcher', role: 'File watcher worker (UtilityProcess)', parent: 'ide-main', condition: 'eager', owner: 'lifecycle dispose (reverse) → kill', allowIdle: false, expected: 1, observable: 'registry', note: 'W2.5 closure measured 2026-12-16: one watcher per folder window at steady state (watcherMain); was mislabeled ondemand/0 before measurement' },
	{ kind: 'debug-adapter', role: 'Debug adapter (DAP)', parent: 'ide-main', condition: 'extension-triggered', owner: 'lifecycle dispose (reverse) → kill', allowIdle: false, expected: 0, observable: 'registry', note: 'debugAdapter.ts spawn/exit report' },
]

/** Extensible slot: new kinds are appended here (one array, one truth). */
export const PROCESS_MANIFEST_EXTENSIONS: ProcessManifestEntry[] = []

export function getProcessManifest(): readonly ProcessManifestEntry[] {
	return [...PROCESS_MANIFEST, ...PROCESS_MANIFEST_EXTENSIONS]
}

/** The kinds the runtime registry may contain without being flagged. */
export function manifestKindSet(): Set<string> {
	return new Set(getProcessManifest().map((entry) => entry.kind))
}
