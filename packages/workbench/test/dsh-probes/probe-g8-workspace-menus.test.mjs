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
assert.match(
	src,
	/id: 'workspace\.rename'[\s\S]*if \(isDshIdeShell\(\)\) return \[\]/,
	'G8 workspace.rename returns empty in IDE shell',
)
assert.match(
	src,
	/id: 'workspace\.delete'[\s\S]*if \(isDshIdeShell\(\)\) return \[\]/,
	'G8 workspace.delete returns empty in IDE shell',
)
assert.match(lib, /isDshIdeShell/, 'shipped ui-workspace lib carries isDshIdeShell (rebuild after src)')
assert.match(
	lib,
	/id:`workspace\.rename`[\s\S]{0,200}isDshIdeShell|id:"workspace\.rename"[\s\S]{0,200}isDshIdeShell|workspace\.rename[\s\S]{0,300}isDshIdeShell/,
	'shipped lib gates workspace.rename near IDE shell check',
)

console.log('OK G8 workspace menus: rename/delete hidden under isDshIdeShell (src+lib)')
