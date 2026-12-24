#!/usr/bin/env node
/**
 * AO-17 P0 — IDE main → Host window registry reporting (source gate).
 *
 * dshMainService subscribes IWindowsMainService window lifecycle events and
 * posts C1 windowEvent to the Host (via dshLink.reportWindowEvent); the Host
 * kernel window-registry + routes are covered by probe-window-registry.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
const main = read('packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts')
const link = read('packages/workbench/src/vs/platform/dsh/electron-main/dshLink.ts')
const proto = read('packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts')

assert.match(main, /watchWindows\(windowsMainService\)/, 'DshMainService watches windows when dsh-parent-pid is set')
assert.match(main, /onDidOpenWindow/, 'subscribes onDidOpenWindow')
assert.match(main, /onDidSignalReadyWindow/, 'subscribes onDidSignalReadyWindow')
assert.match(main, /onDidDestroyWindow/, 'subscribes onDidDestroyWindow')
assert.match(main, /reportWindow\(window, isWorkspaceSwitch \? 'workspace-changed' : 'ready'/, 'reports ready')
assert.match(main, /reportWindow\(window, 'closed'\)/, 'reports closed')
assert.match(main, /win\.on\('focus'/, 'tracks focus')
assert.match(main, /win\.on\('blur'/, 'tracks blur')
assert.match(main, /windowId: `win:\$\{window\.id\}`/, 'windowId is win:<BrowserWindow id>')
assert.match(main, /reportWindowEvent\(\{/, 'posts through dshLink.reportWindowEvent')
assert.match(link, /DSH_SESSION\.windowEvent/, 'dshLink posts to C1 windowEvent path')
assert.match(link, /async reportWindowEvent\(/, 'dshLink exposes reportWindowEvent')
assert.match(proto, /windowEvent: `\$\{DSH_SESSION_ROOT\}\/ide\/window`/, 'protocol has windowEvent')
assert.match(proto, /windowList: `\$\{DSH_SESSION_ROOT\}\/ide\/windows`/, 'protocol has windowList')
console.log('OK ao17 window reporting: DshMainService subscribes open/ready/destroy/focus/blur and posts C1 windowEvent via dshLink')

// --- AO-17 P2 batch 32: closing + workspace-changed reported from IDE main (plan 33 §5.1) ---
assert.match(main, /win\.on\('close', \(\) =>/, 'reports closing from BrowserWindow close')
assert.match(main, /this\.reportWindow\(window, 'closing'\)/, 'closing is the reported type')
assert.match(main, /isWorkspaceSwitch \? 'workspace-changed' : 'ready'/, 'reports workspace-changed when ready fires again for another workspace')
assert.match(main, /this\.reportedWorkspace\.set\(window\.id, wsNow\)/, 'remembers the last reported workspace per window')
assert.match(main, /this\.closeHooked\.has\(win\)/, 'close listener is attached at most once per window')
assert.match(main, /this\.reportedWorkspace\.delete\(window\.id\)/, 'forgets the workspace record when the window is destroyed')
console.log('OK ao17-p2 batch32 window lifecycle: IDE main reports closing (win close) + workspace-changed (ready again for another workspace), idempotent close hook, per-window workspace memory')
