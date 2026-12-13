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

const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const libPath = join(repoRoot, 'dsh', 'client', 'ui-layout', 'lib', 'client.js')
assert.ok(existsSync(libPath), `ui-layout/lib/client.js missing — run node scripts/build-dsh-client.mjs (${libPath})`)
const lib = readFileSync(libPath, 'utf8')

// 1. All six slots declared in the register() children.
const SLOTS = ['sidebar', 'main', 'rightbar', 'shell.bottom', 'shell.overlay', 'shell.leading']
for (const slot of SLOTS) {
	assert.ok(lib.includes(slot), `slot "${slot}" not declared in ui-layout/lib/client.js`)
}
console.log(`OK six slots declared: ${SLOTS.join(', ')}`)

// 2. Portal mount points: the shell renders into IDE canvases, not into a grid.
assert.ok(lib.includes('__DSH_IDE_CANVAS__'), 'ui-layout lib must read __DSH_IDE_CANVAS__ (portal renderer, R-16)')
assert.ok(lib.includes('createPortal'), 'ui-layout lib must use createPortal')
for (const kind of ['sidebar', 'main', 'rightbar']) {
	assert.ok(lib.includes(`data-dsh-canvas-slot`), `portal wrapper marker missing for ${kind}`)
}
assert.ok(lib.includes('data-dsh-shell-park'), 'park host missing: an unpublished canvas must not leak into the document')
console.log('OK portal mount points: __DSH_IDE_CANVAS__ + createPortal + park host')

// 3. `ctx.layout` is provided by ui-layout itself, not re-implemented elsewhere.
assert.ok(lib.includes('provide(`layout`') || lib.includes("provide('layout'"), 'ctx.layout service face missing')
assert.ok(lib.includes('provideRoot'), 'panel-info root hook missing')
console.log('OK ctx.layout provided by ui-layout (service face kept, R-16)')

// 4. The block-name publisher is present (chrome depends on it).
assert.ok(lib.includes('__DSH_IDE_BLOCKS__'), '__DSH_IDE_BLOCKS__ publisher missing')
console.log('OK __DSH_IDE_BLOCKS__ publisher present')

// 5. No second shell package may claim the same module id.
const manifest = JSON.parse(readFileSync(join(repoRoot, 'dsh', 'client', 'lib-manifest.json'), 'utf8'))
assert.ok(manifest.packages.includes('ui-layout'), 'ui-layout must be in lib-manifest')
assert.ok(!manifest.packages.includes('compose-shell'), 'compose-shell must be gone (R-17)')
console.log(`OK lib-manifest: ui-layout in, compose-shell out (${manifest.packages.length} packages)`)
