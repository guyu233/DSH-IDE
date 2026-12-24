#!/usr/bin/env node
/**
 * G8 / IDE-DEF-17 — IDE shell hides workspace rename/delete menus.
 * docs/DSH-IDE-编辑器耦合.md §8.2 · 缺陷根因清单 IDE-DEF-17
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const src = readFileSync(join(repo, 'dsh/client/ui-workspace/src/client/index.ts'), 'utf8')
const lib = readFileSync(join(repo, 'dsh/client/ui-workspace/lib/client.js'), 'utf8')

assert.match(src, /isDshIdeShell/, 'G8 src imports/uses isDshIdeShell')
// DSH 0.4 renamed the context-menu action to workspace.edit (it used to be workspace.rename).
assert.match(
	src,
	/id: 'workspace\.edit'[\s\S]*if \(isDshIdeShell\(\)\) return \[\]/,
	'G8 workspace.edit returns empty in IDE shell',
)
assert.match(
	src,
	/id: 'workspace\.delete'[\s\S]*if \(isDshIdeShell\(\)\) return \[\]/,
	'G8 workspace.delete returns empty in IDE shell',
)
assert.match(lib, /isDshIdeShell/, 'shipped ui-workspace lib carries isDshIdeShell (rebuild after src)')
assert.match(
	lib,
	/workspace\.edit[\s\S]{0,300}isDshIdeShell/,
	'shipped lib gates workspace.edit near IDE shell check',
)
assert.match(
	lib,
	/workspace\.delete`[\s\S]{0,300}isDshIdeShell/,
	'shipped lib gates workspace.delete near IDE shell check',
)

console.log('OK G8 workspace menus: rename/delete hidden under isDshIdeShell (src+lib)')
