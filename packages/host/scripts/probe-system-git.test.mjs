#!/usr/bin/env node
/**
 * System git PATH-first resolve + catalog wiring (align with DSH Host).
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PATH_ONLY } from '../src/adapters/runtime/borrow/catalog.ts'
import { resolveSystemExecutable } from '../src/adapters/runtime/borrow/system-path.ts'

const { pluginRoot: root, repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const gitRow = PATH_ONLY.find((x) => x.id === 'git')
assert.ok(gitRow, 'catalog has git path-only row')
assert.equal(gitRow.systemCommand, 'git')
assert.equal(gitRow.envKey, 'DSH_IDE_BORROWED_GIT')
assert.equal(gitRow.from, undefined)

const resolved = resolveSystemExecutable('git')
if (!resolved) {
	console.log('SKIP system git not on PATH')
	console.log('OK catalog git row shape')
	process.exit(0)
}

assert.ok(existsSync(resolved), `resolved git exists: ${resolved}`)
assert.match(resolved, /git(\.exe)?$/i)

const shims = readFileSync(join(root, 'src/adapters/runtime/borrow/shims.ts'), 'utf8')
assert.match(shims, /git\.cmd/)
assert.match(shims, /tools\.git/)

const materialize = readFileSync(join(root, 'src/adapters/runtime/borrow/materialize.ts'), 'utf8')
assert.match(materialize, /systemCommand/)
assert.match(materialize, /resolveSystemExecutable/)

const gitMain = readFileSync(join(repoRoot, 'packages/workbench/extensions/git/src/main.ts'), 'utf8')
assert.match(gitMain, /DSH_IDE_BORROWED_GIT/)
assert.match(gitMain, /pathHints = \[borrowedGit/)

console.log(`OK system git resolve path=${resolved}`)
