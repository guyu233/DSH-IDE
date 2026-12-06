#!/usr/bin/env node
/**
 * Structural guards for host-asar: policy module must keep denylist / kill switch /
 * in-tree-wins comments and shell must call the candidate helper (not open-code asar).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const policy = readFileSync(join(repo, 'src/vs/workbench/services/dshShell/common/dshClientHostAsarPolicy.ts'), 'utf8')
const source = readFileSync(join(repo, 'src/vs/workbench/services/dshShell/common/dshClientAssetSource.ts'), 'utf8')
const shell = readFileSync(join(repo, 'src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts'), 'utf8')
const assets = readFileSync(join(repo, 'src/vs/workbench/services/dshShell/common/dshClientHostAsarAssets.ts'), 'utf8')

assert.match(policy, /DSH_HOST_ASAR_PACKAGE_DENYLIST/)
assert.match(policy, /DSH_HOST_ASAR_PACKAGE_ALLOWLIST/)
assert.match(policy, /ui-layout/)
assert.match(policy, /DSH_IDE_HOST_ASAR.*=+ *'0'/)
assert.match(policy, /inTreePackages\.has/)
assert.match(policy, /In-tree wins forever/)
// Product allowlist must stay empty after promote (env extras only).
assert.match(policy, /ALLOWLIST:\s*ReadonlySet<string>\s*=\s*new Set\(\[\s*\]\)/)
assert.match(source, /resolveDshClientAssetSource/)
assert.match(source, /Hard guards/)
assert.match(shell, /resolveDshHostAsarCandidateFsPaths/)
assert.match(shell, /tryHostAsarUrlCandidates/)
assert.match(shell, /tryLocalUrlCandidates/)
assert.match(shell, /assetSource !== 'hybrid'/)
assert.doesNotMatch(shell, /DSH_CLIENT_ASSET_SOURCE/)
assert.match(assets, /dsh-client-\$\{ref\.dirName\}/)

console.log('OK host-asar policy guards present in shell/policy modules')
