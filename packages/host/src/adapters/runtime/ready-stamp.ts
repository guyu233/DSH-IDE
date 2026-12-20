/**
 * Ready-stamp gate (runtime-safe leaf).
 *
 * The hot path validates the stamp on every start / auto-launch decision, so
 * this module must stay free of install-time borrow machinery. It imports only
 * leaf modules (paths + discover + app-dir).
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isAppDir } from './app-dir.ts'
import { discoverDsh } from './borrow/discover.ts'
import { EXE_NAME, readyStampPath } from './borrow/paths.ts'

export const READY_STAMP_VERSION = 1

/** H20=A P1 — file-fingerprint (mtime + size) stroke cache for getState() hot path. */
interface StampCacheEntry { fingerprint: string; result: { ok: boolean; stamp?: any; error?: string } }
const stampCache = new Map<string, StampCacheEntry>()

function stampFingerprint(env: NodeJS.ProcessEnv): string | null {
	try {
		const st = statSync(readyStampPath(env))
		return `${st.mtimeMs}:${st.size}`
	} catch { return null }
}

/** Active invalidation: install/start/setState critical actions clear the cache. */
export function invalidateReadyStampCache(env: NodeJS.ProcessEnv = process.env): void {
	stampCache.clear()
}
export const INSTALL_INCOMPLETE =
	'dsh-ide install incomplete; reload plugin to repair (or compile out/ + ensure Desktop)'

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
function readReadyStamp(env = process.env) {
	try {
		const raw = JSON.parse(readFileSync(readyStampPath(env), 'utf8'))
		if (!raw || typeof raw !== 'object') return null
		return raw
	} catch {
		return null
	}
}

/**
 * Validate stamp against live Desktop + disk. Does not materialize.
 * @param {{ stamp?: object | null, env?: NodeJS.ProcessEnv }} [options]
 * @returns {{ ok: true, stamp: object } | { ok: false, error: string }}
 */
export function assertReadyStamp(options: { stamp?: any, env?: NodeJS.ProcessEnv } = {}) {
	const env = options.env ?? process.env
	const explicit = options.stamp !== undefined
	if (!explicit) {
		const fp = stampFingerprint(env)
		if (fp !== null) {
			const hit = stampCache.get(readyStampPath(env) + '|' + fp)
			if (hit !== undefined) return hit.result as any
		}
		const computed = computeReadyStamp(options)
		const after = stampFingerprint(env)
		if (after !== null) stampCache.set(readyStampPath(env) + '|' + after, { fingerprint: after, result: computed as any })
		return computed as any
	}
	return computeReadyStamp(options)
}

function computeReadyStamp(options: { stamp?: any, env?: NodeJS.ProcessEnv } = {}) {
	const env = options.env ?? process.env
	const stamp = options.stamp !== undefined ? options.stamp : readReadyStamp(env)
	if (!stamp || stamp.version !== READY_STAMP_VERSION) {
		return { ok: false, error: INSTALL_INCOMPLETE }
	}
	if (typeof stamp.appDir !== 'string' || !isAppDir(stamp.appDir)) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: appDir invalid` }
	}
	if (typeof stamp.cliJs !== 'string' || !existsSync(stamp.cliJs)) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: out/cli.js missing` }
	}
	if (typeof stamp.runtimeDir !== 'string' || !existsSync(join(stamp.runtimeDir, EXE_NAME))) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: borrowed Electron missing` }
	}
	if (typeof stamp.shimIdeCmd !== 'string' || !existsSync(stamp.shimIdeCmd)) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: dsh-ide.cmd shim missing` }
	}

	const found = discoverDsh()
	if (!found.root) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: DSH Desktop not found` }
	}
	if (resolve(found.root) !== resolve(stamp.dshRoot) || found.version !== stamp.electronVersion) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: Desktop version/root changed — repair required` }
	}

	return { ok: true, stamp }
}
