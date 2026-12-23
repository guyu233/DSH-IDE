#!/usr/bin/env node
/**
 * AO-17 P1 renderer crash auto-rebuild probe (static; no Electron).
 * Pins: overlay patch 904 exists in the manifest; materialized windowImpl has the PROCESS_GONE
 * auto-rebuild branch gated by __DSH_IDE_RENDERER_RECOVERY__ (500/1500/3000ms, max 3/60s, then stock dialog);
 * dshMainService sets the flag for the DSH shell; the stock dialog remains as fallback.
 */
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const manifest = JSON.parse(readFileSync(join(root, 'dsh', 'workbench-overlays', 'manifest.json'), 'utf8'))
assert.ok(manifest.patches.some(p => p.id === '904' && p.target === 'src/vs/platform/windows/electron-main/windowImpl.ts'), 'manifest has patch 904 for windowImpl')
assert.ok(existsSync(join(root, 'dsh', 'workbench-overlays', 'patches', '904.patch')), '904.patch exists')
const win = readFileSync(join(root, 'packages', 'workbench', 'src', 'vs', 'platform', 'windows', 'electron-main', 'windowImpl.ts'), 'utf8')
assert.match(win, /__DSH_IDE_RENDERER_RECOVERY__/, 'windowImpl reads the renderer recovery flag')
assert.match(win, /__DSH_IDE_RENDERER_CRASH_STATE__/, 'windowImpl keeps crash state for throttling')
assert.match(win, /const delay = state\.count === 1 \? 500 : state\.count === 2 \? 1500 : 3000;/, 'backoff 500/1500/3000ms')
assert.match(win, /if \(state\.count <= 3\) \{/, 'max 3 auto rebuilds in window')
assert.match(win, /void this\.destroyWindow\(true, false\)/, 'reopen same workspace via destroyWindow(true)')
const pg = win.indexOf('else if (type === WindowError.PROCESS_GONE)')
const auto = win.indexOf('__DSH_IDE_RENDERER_RECOVERY__', pg)
const stock = win.indexOf('const reopen = response === 0;', pg)
assert.ok(pg >= 0 && auto > pg && stock > auto, 'auto branch sits inside PROCESS_GONE before the stock dialog choice')
const main = readFileSync(join(root, 'dsh', 'workbench-overlays', 'new-files', 'src', 'vs', 'platform', 'dsh', 'electron-main', 'dshMainService.ts'), 'utf8')
assert.match(main, /\.__DSH_IDE_RENDERER_RECOVERY__ = true;/, 'dshMainService enables renderer recovery')
console.log('OK ao17-p1 renderer crash auto-rebuild: patch 904 in manifest; windowImpl PROCESS_GONE auto-rebuild (500/1500/3000ms, max 3/60s) gated by __DSH_IDE_RENDERER_RECOVERY__ set by dshMainService; stock dialog fallback kept')
