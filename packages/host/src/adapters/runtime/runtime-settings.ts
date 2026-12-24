/**
 * AO-17 P2 batch 31 — Host-published runtime settings document (plan 33 §7.3).
 *
 * The Host owns the plugin settings; IDE main owns the LSH pool. To apply an `lsh.*` change to a
 * *running* IDE the Host rewrites one small JSON document under the IDE user-data directory and IDE
 * main polls it (`DSH_IDE_RUNTIME_SETTINGS` + `fs.watchFile`). The write is atomic (temp + rename), so
 * a reader never observes a half-written document; the launcher stamps the same path into the IDE env.
 *
 * The document carries the plugin-row field names (`idleMinutes`, not `idleMs`) so that every publish is
 * complete and self-contained: a field removed from the plugin row simply disappears from the next file.
 */
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** File name under the IDE user-data directory. */
export const RUNTIME_SETTINGS_FILE = 'dsh-ide-runtime-settings.json'

/** Plugin-row values that may change the LSH pool at runtime. */
export interface RuntimeLshValues {
	lshIdleMinutes?: number
	lshMaxServers?: number
	lshStartupTimeoutMs?: number
	lshWatchdogMs?: number
	/** AO-17 P2 batch 36: diagnostics budget (plan 33 §6 lsh.diagnosticQuietMs / lsh.diagnosticMaxMs). */
	lshDiagnosticQuietMs?: number
	lshDiagnosticMaxMs?: number
	lshLanguages?: string
}

export function runtimeSettingsPath(userDataDir: string): string {
	return join(userDataDir, RUNTIME_SETTINGS_FILE)
}

/**
 * Normalise the plugin row into the wire document. Invalid values are omitted (the IDE falls back to its
 * defaults on its next pool creation, matching `lshLaunchEnv`). Only `languages` is a string; pool limits are
 * converted to milliseconds by `parseRuntimeLshSettings` on the IDE side.
 */
export function runtimeSettingsDocument(values: RuntimeLshValues): Record<string, unknown> {
	const lsh: Record<string, unknown> = {}
	const positive = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined)
	const idleMinutes = positive(values.lshIdleMinutes)
	if (idleMinutes !== undefined) lsh.idleMinutes = idleMinutes
	const maxServers = positive(values.lshMaxServers)
	if (maxServers !== undefined) lsh.maxServers = maxServers
	const startupTimeoutMs = positive(values.lshStartupTimeoutMs)
	if (startupTimeoutMs !== undefined) lsh.startupTimeoutMs = Math.floor(startupTimeoutMs)
	const watchdogMs = positive(values.lshWatchdogMs)
	if (watchdogMs !== undefined) lsh.watchdogMs = Math.floor(watchdogMs)
	const diagnosticQuietMs = positive(values.lshDiagnosticQuietMs)
	if (diagnosticQuietMs !== undefined) lsh.diagnosticQuietMs = Math.floor(diagnosticQuietMs)
	const diagnosticMaxMs = positive(values.lshDiagnosticMaxMs)
	if (diagnosticMaxMs !== undefined) lsh.diagnosticMaxMs = Math.floor(diagnosticMaxMs)
	if (typeof values.lshLanguages === 'string' && values.lshLanguages.trim() !== '') lsh.languages = values.lshLanguages.trim()
	return { version: 1, lsh }
}

/** Deterministic serialisation so the caller can skip a rewrite when nothing changed. */
export function serializeRuntimeSettings(document: Record<string, unknown>): string {
	return JSON.stringify(document) + '\n'
}

/**
 * Write the document atomically (temp + rename). Returns the path and exact text on success, or a typed
 * error; never throws (a settings change must not break the Host plugin).
 */
export function writeRuntimeSettings(userDataDir: string, values: RuntimeLshValues): { ok: true; path: string; text: string } | { ok: false; error: string } {
	try {
		const path = runtimeSettingsPath(userDataDir)
		mkdirSync(dirname(path), { recursive: true })
		const text = serializeRuntimeSettings(runtimeSettingsDocument(values))
		const temp = `${path}.${process.pid}.tmp`
		writeFileSync(temp, text, 'utf8')
		renameSync(temp, path)
		return { ok: true, path, text }
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : String(error) }
	}
}
