#!/usr/bin/env node
/**
 * R-18 shell contract: the six slots are declared, the portal mount points are
 * published, and `ctx.layout` is provided by `ui-layout` itself.
 *
 * Static assertions over the built `dsh/client/ui-layout/lib/client.js`, because
 * that file — not `src` — is what the IDE boot loads. A missing slot here means
 * the running shell silently loses a seat.
 *
 * Six slots (unchanged contract):
 *   sidebar · main · rightbar · shell.bottom · shell.overlay · shell.leading
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)

const libPath = join(repoRoot, 'dsh', 'client', 'ui-layout', 'lib', 'client.js')
assert.ok(existsSync(libPath), `ui-layout/lib/client.js missing — run node scripts/build-dsh-client.mjs (${libPath})`)
const lib = readFileSync(libPath, 'utf8')

// 1. All six slots declared in the register() children.
const SLOTS = ['sidebar', 'main', 'rightbar', 'shell.bottom', 'shell.overlay', 'shell.leading']
for (const slot of SLOTS) {
	assert.ok(lib.includes(slot), `slot "${slot}" not declared in ui-layout/lib/client.js`)
}
console.log(`OK six slots declared: ${SLOTS.join(', ')}`)

// 2. Wave 2 (WB-Q4/Q13): the upstream grid is the layout root. `sidebar` and
// `main` render inline in the frame; only `rightbar` is portalled into the
// IDE editor-tab canvas. There is no zero-size park host in the shell.
assert.ok(lib.includes('__DSH_IDE_CANVAS__'), 'ui-layout lib must read __DSH_IDE_CANVAS__ (rightbar editor canvas)')
assert.ok(lib.includes('createPortal'), 'ui-layout lib must use createPortal for the rightbar editor tab')
assert.ok(lib.includes('data-dsh-canvas-slot') && lib.includes('rightbar'), 'rightbar portal wrapper marker missing')
assert.ok(!lib.includes('data-dsh-shell-park'), 'park host must be gone: the embedded grid is the only layout root')
assert.ok(lib.includes('ResizeObserver') && lib.includes('setViewportWidth'), 'frame must measure its real box (ResizeObserver → setViewportWidth)')
assert.ok(lib.includes('data-ds-dark-theme'), 'ThemePresenter roots must receive the dark attribute (IDE tokens on bridge roots)')
console.log('OK layout root: upstream grid + real-box ResizeObserver + rightbar-only portal (no park host)')

// 3. `ctx.layout` is provided by ui-layout itself, not re-implemented elsewhere.
assert.ok(lib.includes('provide(`layout`') || lib.includes("provide('layout'"), 'ctx.layout service face missing')
assert.ok(lib.includes('provideRoot'), 'panel-info root hook missing')
console.log('OK ctx.layout provided by ui-layout (service face kept, R-16)')

// 4. Wave 2: block names are published by the Workbench surface service
// (MutationObserver over the host subtree), not by the shell frame.
const surfaceSource = readFileSync(join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshSurface', 'electron-browser', 'dshSurfaceService.ts'), 'utf8')
assert.ok(surfaceSource.includes('new MutationObserver(') && surfaceSource.includes('this.blockBridge.setNames('),
	'DshSurfaceService must publish [data-slot] block names from the host subtree')
assert.ok(!lib.includes('__DSH_IDE_BLOCKS__'), 'ui-layout must not publish block names any more')
console.log('OK block names published by DshSurfaceService host-subtree observer')

// 5. No second shell package may claim the same module id.
const manifest = JSON.parse(readFileSync(join(repoRoot, 'dsh', 'client', 'lib-manifest.json'), 'utf8'))
assert.ok(manifest.packages.includes('ui-layout'), 'ui-layout must be in lib-manifest')
assert.ok(!manifest.packages.includes('compose-shell'), 'compose-shell must be gone (R-17)')
console.log(`OK lib-manifest: ui-layout in, compose-shell out (${manifest.packages.length} packages)`)
