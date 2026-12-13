/**
 * Startup window policy — the single owner of "which surface comes up when
 * DeepSeek Harness starts".
 *
 * Three product targets, chosen in the DSH-IDE settings section:
 *   ide      always bring up DSH-IDE at startup
 *   desktop  never auto-open the IDE; DSH desktop alone (shipped default)
 *   last     re-open whichever surface the user was in when Harness exited
 *
 * `last` is Cursor's "Last Used Windows": a restore policy over the surface that
 * was in use at exit, NOT "the window that happened to close last". Closing the
 * IDE mid-session means the app is what remains in use, so it records `desktop`;
 * quitting with the IDE open records `ide`. The editor's window layer separately
 * decides *which* window comes back (the launcher speaks `--dsh-restore-windows`).
 *
 * State lives in `<stateRoot>/startup-window.json`. The settings control is the
 * only writer of `target`; the IDE lifecycle is the only writer of `lastSurface`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { stateRoot } from './borrow/paths.mjs'
import { join } from 'node:path'
import { trace } from '../shared/trace.mjs'

const STARTUP_TARGET_IDE = 'ide'
const STARTUP_TARGET_DESKTOP = 'desktop'
const STARTUP_TARGET_LAST = 'last'

/** Ordered for UI parity (settings radiogroup renders in this order). */
export const STARTUP_TARGETS = Object.freeze([
	STARTUP_TARGET_IDE,
	STARTUP_TARGET_DESKTOP,
	STARTUP_TARGET_LAST,
])

/** Shipped behavior preserved: DSH desktop only until the user chooses. */
export const DEFAULT_STARTUP_TARGET = STARTUP_TARGET_DESKTOP

export const SURFACE_IDE = 'ide'
export const SURFACE_DESKTOP = 'desktop'

const STATE_FILE = 'startup-window.json'
const STATE_VERSION = 2

function startupStatePath(env = process.env) {
	return join(stateRoot(env), STATE_FILE)
}

/** @returns {'ide' | 'desktop' | 'last' | null} */
export function normalizeStartupTarget(value) {
	return typeof value === 'string' && STARTUP_TARGETS.includes(value) ? value : null
}

/** @returns {'ide' | 'desktop' | null} */
function normalizeSurface(value) {
	return value === SURFACE_IDE || value === SURFACE_DESKTOP ? value : null
}

/**
 * Read the policy file. Missing or unreadable means "no policy yet" — never a throw.
 * A v1 file's `lastClosed` still reads as the surface (the flag moved, not the values).
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ target: string | null, lastSurface: string | null, path: string }}
 */
export function readStartupState(env = process.env) {
	const path = startupStatePath(env)
	if (!existsSync(path)) {
		return { target: null, lastSurface: null, path }
	}
	try {
		const parsed = JSON.parse(readFileSync(path, 'utf8'))
		return {
			target: normalizeStartupTarget(parsed?.target),
			lastSurface: normalizeSurface(parsed?.lastSurface ?? parsed?.lastClosed),
			path,
		}
	} catch (error) {
		trace(`startup state unreadable (${error?.message ?? error}); treating as unset`)
		return { target: null, lastSurface: null, path }
	}
}

/**
 * Merge-write the policy file. Unknown surfaces/targets are dropped, not stored.
 * @param {{ target?: string | null, lastSurface?: string | null }} patch
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ ok: boolean, target: string | null, lastSurface: string | null, error?: string }}
 */
function writeStartupState(patch, env = process.env) {
	const current = readStartupState(env)
	const target = patch && 'target' in patch
		? normalizeStartupTarget(patch.target)
		: current.target
	const lastSurface = patch && 'lastSurface' in patch
		? normalizeSurface(patch.lastSurface)
		: current.lastSurface
	const next = {
		version: STATE_VERSION,
		target: target ?? null,
		lastSurface: lastSurface ?? null,
		updatedAt: new Date().toISOString(),
	}
	try {
		mkdirSync(stateRoot(env), { recursive: true })
		writeFileSync(current.path, `${JSON.stringify(next, null, '\t')}\n`, 'utf8')
		return { ok: true, target: next.target, lastSurface: next.lastSurface }
	} catch (error) {
		trace(`startup state write failed: ${error?.message ?? error}`)
		return {
			ok: false,
			target: next.target,
			lastSurface: next.lastSurface,
			error: String(error?.message ?? error),
		}
	}
}

/**
 * Set the startup target (settings control path).
 * @param {unknown} value
 * @param {NodeJS.ProcessEnv} [env]
 */
export function setStartupTarget(value, env = process.env) {
	const target = normalizeStartupTarget(value)
	if (!target) {
		return { ok: false, code: 'bad-request', error: `unknown startup target: ${String(value)}` }
	}
	const written = writeStartupState({ target }, env)
	if (!written.ok) {
		return { ok: false, code: 'write-failed', error: written.error }
	}
	return { ok: true, target: written.target, lastSurface: written.lastSurface }
}

/**
 * Record the surface the user is left in (`last` resumes from it).
 * @param {'ide' | 'desktop'} surface
 * @param {NodeJS.ProcessEnv} [env]
 */
export function recordLastSurface(surface, env = process.env) {
	const normalized = normalizeSurface(surface)
	if (!normalized) {
		return { ok: false, error: `unknown surface: ${String(surface)}` }
	}
	const written = writeStartupState({ lastSurface: normalized }, env)
	return { ok: written.ok, lastSurface: normalized, error: written.error }
}

/**
 * The one startup decision.
 *
 * A policy target wins when present; `last` resolves through the recorded
 * surface, and an unknown record keeps the IDE closed (no surprise windows).
 *
 * @param {{ target?: string | null, lastSurface?: string | null }} input
 * @returns {{ launchIde: boolean, source: 'policy' | 'default', target: string, lastSurface: string | null }}
 */
export function resolveStartupLaunch(input = {}) {
	const target = normalizeStartupTarget(input.target)
	const lastSurface = normalizeSurface(input.lastSurface)
	if (target === STARTUP_TARGET_IDE) {
		return { launchIde: true, source: 'policy', target, lastSurface }
	}
	if (target === STARTUP_TARGET_DESKTOP) {
		return { launchIde: false, source: 'policy', target, lastSurface }
	}
	if (target === STARTUP_TARGET_LAST) {
		return { launchIde: lastSurface === SURFACE_IDE, source: 'policy', target, lastSurface }
	}
	return { launchIde: false, source: 'default', target: DEFAULT_STARTUP_TARGET, lastSurface }
}

/**
 * Startup target → IDE restore mode (`window.restoreWindows`).
 *
 * Both `ide` and `last` mean "bring back the window I last used" — Cursor's
 * "Last Used Windows" — so the editor never resurrects every window from the
 * previous session. `desktop` opens no editor at all and therefore has no mode.
 *
 * @param {unknown} target
 * @returns {'one' | null}
 */
export function restoreModeForStartupTarget(target) {
	const normalized = normalizeStartupTarget(target)
	if (normalized === STARTUP_TARGET_IDE || normalized === STARTUP_TARGET_LAST) {
		return 'one'
	}
	return null
}
