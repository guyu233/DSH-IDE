#!/usr/bin/env node
/**
 * Regression probe: replacing `<runtime>/resources/app` must remove only the
 * junction link, never the previously linked app tree.
 *
 * Electron's bundled Node follows directory junctions during recursive
 * rmSync (system Node does not), so this probe is also run under
 * ELECTRON_RUN_AS_NODE=1 to reproduce the real Host runtime behaviour.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureVSCodeApp } from '../src/adapters/runtime/borrow/electron.ts'

const root = mkdtempSync(join(tmpdir(), 'dsh-ide-vscode-app-link-'))
try {
  const runtime = join(root, 'runtime')
  const appA = join(root, 'appA')
  const appB = join(root, 'appB')
  mkdirSync(appA, { recursive: true }); mkdirSync(appB, { recursive: true })
  writeFileSync(join(appA, 'out-marker.txt'), 'A')
  writeFileSync(join(appB, 'out-marker.txt'), 'B')
  const first = ensureVSCodeApp(runtime, appA)
  assert.equal(first.action, 'junction')
  assert.equal(realpathSync(join(runtime, 'resources', 'app')), realpathSync(appA))
  const second = ensureVSCodeApp(runtime, appB)
  assert.equal(second.action, 'junction')
  assert.equal(realpathSync(join(runtime, 'resources', 'app')), realpathSync(appB))
  assert.equal(existsSync(join(appA, 'out-marker.txt')), true, 'previous app tree must survive the link swap')
  assert.equal(existsSync(join(appB, 'out-marker.txt')), true, 'new app tree must survive')
  console.log('OK vscode-app-link-swap: previous app tree survives junction replacement')
} finally {
  rmSync(root, { recursive: true, force: true })
}