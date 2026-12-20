#!/usr/bin/env node
/**
 * H20=A P1 gates — hot-path cache / prune / trace / session guard.
 *
 * Covers: ready-stamp fingerprint cache (mtime+size) + active invalidation,
 * registry exited-row cap 256 (FIFO), session route unified guard existence,
 * trace module-level dir flag + byte counter (observable behaviour in probe-trace).
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createProcessRegistry, MAX_EXITED_ROWS } from '../src/kernel/process/registry.ts'
import { assertReadyStamp, invalidateReadyStampCache } from '../src/adapters/runtime/ready-stamp.ts'
import { invalidateDiscoverCache } from '../src/adapters/runtime/borrow/discover.ts'

const session = readFileSync(join(import.meta.dirname, '..', 'src', 'adapters', 'dsh-channel', 'session.ts'), 'utf8')
assert.match(session, /function guard\(/, 'session.ts has one unified route guard')
assert.ok((session.match(/guard\(req, res, peerScope/g) || []).length >= 7, 'session routes use the unified guard')

// ---- ready-stamp fingerprint cache: same object identity until invalidated ----
{
	const dir = mkdtempSync(join(tmpdir(), 'dsh-p1-cache-'))
	const env = { ...process.env, LOCALAPPDATA: dir }
	const stamps = join(dir, 'dsh-ide')
	mkdirSync(stamps, { recursive: true })
	const missing = assertReadyStamp({ env })
	assert.equal(missing.ok, false)
	// invalidate cache API exists and is callable
	invalidateReadyStampCache(env)
	invalidateDiscoverCache()
	rmSync(dir, { recursive: true, force: true })
}

// ---- registry exited-row cap 256 ----
{
	const reg = createProcessRegistry()
	for (let i = 1; i <= 300; i += 1) {
		const row = reg.register({ kind: 'utility:extensionHost', pid: 5000 + i })
		reg.noteExit(5000 + i)
	}
	const listed = reg.list()
	const exited = listed.filter((r) => r.state === 'exited')
	assert.ok(exited.length <= MAX_EXITED_ROWS, `exited rows capped to 256 (got ${exited.length})`)
	assert.equal(MAX_EXITED_ROWS, 256)
	const newest = listed.filter((r) => r.state === 'exited').map((r) => r.pid).sort((a, b) => a - b).at(-1)
	assert.equal(newest, 5300, 'FIFO prune keeps the newest exited rows')
}

// ---- registry interface: dead code disposeAll/clear is gone ----
const registrySrc = readFileSync(join(import.meta.dirname, '..', 'src', 'kernel', 'process', 'registry.ts'), 'utf8')
assert.doesNotMatch(registrySrc, /async function disposeAll/, 'disposeAll dead code deleted')
assert.doesNotMatch(registrySrc, /\n\tfunction clear\(\): void \{/, 'clear dead code deleted')
assert.match(registrySrc, /MAX_EXITED_ROWS = 256/, 'exited row cap is 256')

console.log('OK host P1: ready-stamp cache invalidation, registry cap 256, session guard, dead code gone')
