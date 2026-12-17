#!/usr/bin/env node
/**
 * Shared trace sink: bounded, never throws, honours DSH_HOME.
 *
 * A long-lived Host with no IDE open must not grow this file without bound, and
 * tracing must never take down a product path — both promises are cheap to
 * verify offline and expensive to discover in the field.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const home = mkdtempSync(join(tmpdir(), 'dsh-ide-trace-'))
process.env.DSH_HOME = home

const { trace } = await import(pathToFileURL(join(import.meta.dirname, '..', 'src', 'shared', 'trace.ts')).href)
const logPath = join(home, 'dsh-ide-trace.log')

// ---- writes under DSH_HOME, never the real home ---------------------------
assert.equal(existsSync(logPath), false, 'no file before the first trace')
trace('hello world')
assert.equal(existsSync(logPath), true, 'DSH_HOME wins over the user home')
const line = readFileSync(logPath, 'utf8')
assert.match(line, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z hello world\n$/, 'one ISO-stamped line per call')
trace('second')
assert.equal(readFileSync(logPath, 'utf8').split('\n').filter(Boolean).length, 2, 'appends rather than truncates')

// ---- rotation keeps the previous file at .1 ------------------------------
writeFileSync(logPath, 'x'.repeat(2 * 1024 * 1024 + 1))
trace('after rotate')
assert.equal(statSync(`${logPath}.1`).size, 2 * 1024 * 1024 + 1, 'the oversized file becomes .1')
assert.match(readFileSync(logPath, 'utf8'), /after rotate/, 'a fresh log starts after rotation')

// ---- an unwritable target is swallowed -----------------------------------
process.env.DSH_HOME = join(home, 'file-not-dir', 'nested')
assert.doesNotThrow(() => trace('must not throw'), 'tracing never breaks the caller')

console.log('OK trace: DSH_HOME sink, append, 2 MiB rotation, never throws')

rmSync(home, { recursive: true, force: true })
