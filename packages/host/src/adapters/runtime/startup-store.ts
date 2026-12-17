/**
 * W4.1 Runtime adapter — startup-window.json state store (StateStorePort impl).
 * Split from packages/host/src/adapters/runtime/startup-store.ts: fs reads/writes + stateRoot path; policy is pure (kernel/config).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { stateRoot } from './borrow/paths.ts'
import { trace } from '../../shared/trace.ts'
import { normalizeStartupTarget, normalizeSurface } from '../../kernel/config/startup-policy.ts'

const STATE_FILE = 'startup-window.json'
const STATE_VERSION = 2

export function startupStatePath(env = process.env) {
	return join(stateRoot(env), STATE_FILE)
}

export function readStartupState(env = process.env) {
	const path = startupStatePath(env)
	if (!existsSync(path)) return { target: null, lastSurface: null, path }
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

export function writeStartupState(patch, env = process.env) {
	const current = readStartupState(env)
	const target = patch && 'target' in patch ? normalizeStartupTarget(patch.target) : current.target
	const lastSurface = patch && 'lastSurface' in patch ? normalizeSurface(patch.lastSurface) : current.lastSurface
	const next = { version: STATE_VERSION, target: target ?? null, lastSurface: lastSurface ?? null, updatedAt: new Date().toISOString() }
	try {
		mkdirSync(stateRoot(env), { recursive: true })
		writeFileSync(current.path, `${JSON.stringify(next, null, '\t')}\n`, 'utf8')
		return { ok: true, target: next.target, lastSurface: next.lastSurface }
	} catch (error) {
		trace(`startup state write failed: ${error?.message ?? error}`)
		return { ok: false, target: next.target, lastSurface: next.lastSurface, error: String(error?.message ?? error) }
	}
}

export function setStartupTarget(value, env = process.env) {
	const target = normalizeStartupTarget(value)
	if (!target) return { ok: false, code: 'bad-request', error: `unknown startup target: ${String(value)}` }
	const written = writeStartupState({ target }, env)
	if (!written.ok) return { ok: false, code: 'write-failed', error: written.error }
	return { ok: true, target: written.target, lastSurface: written.lastSurface }
}

export function recordLastSurface(surface, env = process.env) {
	const normalized = normalizeSurface(surface)
	if (!normalized) return { ok: false, error: `unknown surface: ${String(surface)}` }
	const written = writeStartupState({ lastSurface: normalized }, env)
	return { ok: written.ok, lastSurface: normalized, error: written.error }
}
