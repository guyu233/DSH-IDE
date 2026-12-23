#!/usr/bin/env node
/**
 * AO-17 P0 — same-folder second open: focus existing window; --new-window forces a second window.
 * Source gate on the materialized workbench windowsMainService: the existing-workspace /
 * existing-folder reuse checks must be skipped when openConfig.forceNewWindow is true.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const here = import.meta.dirname
const repo = join(here, '..', '..', '..')
const src = readFileSync(join(repo, 'packages/workbench/src/vs/platform/windows/electron-main/windowsMainService.ts'), 'utf8')
const ws = src.indexOf('const windowsOnWorkspace = openConfig.forceNewWindow === true ? [] : coalesce(')
const fd = src.indexOf('const windowsOnFolderPath = openConfig.forceNewWindow === true ? [] : coalesce(')
assert.ok(ws > 0, 'existing-workspace reuse is skipped for --new-window')
assert.ok(fd > 0, 'existing-folder reuse is skipped for --new-window')
// Without --new-window the reuse path still focuses the existing same-folder window.
assert.ok(src.includes('addUsedWindow(this.doOpenFilesInExistingWindow(openConfig, windowOnFolderPath, filesToOpenInWindow)'), 'reuse focuses existing window when not forced')
assert.ok(src.includes('this.focusMainOrChildWindow(window);'), 'existing-window path focuses the window')
console.log('OK ao17 same-folder open: default reuses+focuses existing window; openConfig.forceNewWindow (--new-window) bypasses reuse for workspace and folder')