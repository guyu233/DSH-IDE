#!/usr/bin/env node
/**
 * Borrow envelope guard (refactor plan R-10 / S1, architecture §6.3).
 *
 * The Host publishes borrowed tool paths as `DSH_IDE_BORROWED_*` environment
 * variables; three places name them:
 *
 *   1. the producer  — `packages/host/src/adapters/runtime/borrow/catalog.ts` (`envKey` per row)
 *                      and `src/adapters/runtime/borrow/materialize.ts`
 *   2. the shared reader — `packages/workbench/src/vs/platform/dsh/common/dshBorrow.ts` (`DSH_BORROW_ENV`)
 *   3. one extension — `extensions/git/src/main.ts` reads `DSH_IDE_BORROWED_GIT`
 *
 * (3) cannot import (2): `extensions/git/src` never imports `src/vs`, which is the
 * layering wall. So R-10's "single entry" cannot be code reuse here; the
 * achievable invariant is that all three name the SAME strings. A typo in any one
 * of them silently disables borrowing, and no current test would notice.
 *
 * This probe asserts that every env name the extension reads is declared by the
 * producer catalog and by the shared reader. It does not run anything.
 *
 * Usage: node packages/host/scripts/probe-borrow-envelope.test.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const CATALOG = join(repoRoot, 'packages/host', 'src', 'adapters', 'runtime', 'borrow', 'catalog.ts')
const MATERIALIZE = join(repoRoot, 'packages/host', 'src', 'adapters', 'runtime', 'borrow', 'materialize.ts')
const SHARED = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', 'dshBorrow.ts')
const GIT_EXT = join(repoRoot, 'packages', 'workbench', 'extensions', 'git', 'src', 'main.ts')

/** Every `DSH_IDE_BORROWED_*` literal in a file. */
function envNamesIn(file) {
	const text = readFileSync(file, 'utf8')
	return new Set([...text.matchAll(/(DSH_IDE_BORROWED_[A-Z0-9_]+)/g)].map((m) => m[1]))
}

const produced = new Set([...envNamesIn(CATALOG), ...envNamesIn(MATERIALIZE)])
const readShared = envNamesIn(SHARED)
const readExtension = envNamesIn(GIT_EXT)

assert.ok(produced.size > 0, 'catalog/materialize must declare at least one DSH_IDE_BORROWED_* env name')
assert.ok(readShared.size > 0, 'dshBorrow.ts must declare the shared env table')
assert.ok(readExtension.size > 0, 'extensions/git must still consume the borrow envelope (or this guard is obsolete)')

/** Names the extension reads that nobody produces — that read can only ever be undefined. */
const orphanReads = [...readExtension].filter((name) => !produced.has(name))
assert.deepEqual(orphanReads, [], `extensions/git reads env names the producer never sets: ${orphanReads.join(', ')}`)

/** Names the extension reads that the shared reader does not know about. */
const unsharedReads = [...readExtension].filter((name) => !readShared.has(name))
assert.deepEqual(
	unsharedReads,
	[],
	`extensions/git reads env names missing from dshBorrow.ts DSH_BORROW_ENV: ${unsharedReads.join(', ')}`,
)

console.log(
	`OK borrow envelope: producer ${produced.size} names, shared reader ${readShared.size}, extension reads ${[...readExtension].join(', ')} — all produced and shared`,
)
