#!/usr/bin/env node
/**
 * AO stage 2 / BC-1 — deferred non-first-screen plugins in the in-tree modules client.
 * The fork lives in dsh/ide-overlays/client/modules; the IDE shell injects the list and
 * loads the local modules client for bootstrap. Host manifest/batches stay untouched.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const here = import.meta.dirname
const repo = join(here, '..', '..', '..')
const overlay = join(repo, 'dsh/ide-overlays/client/modules/src/client/entries.ts')
assert.ok(existsSync(overlay), 'modules overlay entries.ts exists')
const src = readFileSync(join(repo, 'dsh/client/modules/src/client/entries.ts'), 'utf8')
for (const needle of ['__DSH_IDE_DEFER_PLUGINS__', 'deferredPluginIds', 'createDeferred', 'requestIdleCallback', 'eager = manifest.plugins.filter']) assert.ok(src.includes(needle), 'entries.ts has ' + needle)
assert.ok(readFileSync(join(repo, 'dsh/ide-overlays/client/modules/src/client/entries.ts'), 'utf8') === src, 'live src equals overlay')
const reg = JSON.parse(readFileSync(join(repo, 'dsh/ide-overlays/client-overlays.json'), 'utf8'))
assert.ok(reg.packages.modules, 'registry lists modules (24th fork package)')
assert.ok(reg.packages.modules.files['src/client/entries.ts'], 'registry lists entries.ts')
const lib = readFileSync(join(repo, 'dsh/client/modules/lib/client.js'), 'utf8')
assert.ok(lib.includes('__DSH_IDE_DEFER_PLUGINS__'), 'built modules lib carries the deferral')
const manifest = JSON.parse(readFileSync(join(repo, 'dsh/client/lib-manifest.json'), 'utf8'))
assert.ok(manifest.packages.includes('modules'), 'lib-manifest ships modules in-tree')
assert.equal(manifest.sources.modules, 'in-tree')
const shell = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts'), 'utf8')
assert.ok(shell.includes('__DSH_IDE_DEFER_PLUGINS__'), 'IDE shell names the deferral global')
assert.ok(shell.includes('DSH_IDE_DEFERRED_PLUGINS'), 'IDE shell defines the deferred plugin list')
assert.ok(shell.includes('bootstrapLocalCandidates') && shell.includes('loadFirstCandidate(bootstrapLocalCandidates'), 'IDE shell loads in-tree modules for bootstrap')
assert.ok(shell.includes('@deepseek-ai/dsh-client-ui-plugin-recommendations') && shell.includes('@deepseek-ai/dsh-client-ui-plugin-market'), 'deferred list names recommendations + market')
assert.ok(shell.includes('restoreGlobal(global, DSH_DEFER_PLUGINS_GLOBAL, originalDeferPlugins)'), 'dispose restores the global')
console.log('OK bc1 deferred plugins: modules overlay (24th fork) + entries.ts idle creation + shell global/list/local bootstrap + lib/manifest wired')