#!/usr/bin/env node
/**
 * Contract: client assets are in-tree only. Host-asar hybrid lane must stay gone.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const source = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshShell/common/dshClientAssetSource.ts'), 'utf8')
const shell = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts'), 'utf8')

assert.match(source, /export type DshClientAssetSource = 'in-tree'/)
assert.match(source, /return 'in-tree'/)
assert.doesNotMatch(source, /'hybrid'/)
assert.doesNotMatch(shell, /resolveDshHostAsarCandidateFsPaths/)
assert.doesNotMatch(shell, /tryHostAsarUrlCandidates/)
assert.match(shell, /tryLocalUrlCandidates/)
assert.match(shell, /in-tree only/)

console.log('OK client assets in-tree only (host-asar hybrid removed)')
