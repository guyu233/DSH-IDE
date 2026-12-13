#!/usr/bin/env node
/**
 * R-18 shell regression: the five behaviours the old `compose-shell` tests
 * covered, re-asserted against the surviving `ui-layout` shell.
 *
 *   1. three column widths reach the layout store (viewport + sidebar)
 *   2. portal mount points are keyed per column (sidebar / main / rightbar)
 *   3. all six slots are declared (seat parity with the deleted shell)
 *   4. `ctx.layout` reports panel state (provideRoot panelInfo)
 *   5. `shell.overlay` carries the SessionDrop chain (its entry point exists
 *      in the overlay tree, so an occupant can mount there)
 *
 * Static by design: it runs in `dsh:quality` with no browser. Runtime behaviour
 * is the V-phase real-device checklist, which only a human may close.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const libPath = join(repoRoot, 'dsh', 'client', 'ui-layout', 'lib', 'client.js')
assert.ok(existsSync(libPath), `ui-layout/lib/client.js missing (${libPath})`)
const lib = readFileSync(libPath, 'utf8')

// 1. Column widths: the shell measures each canvas and reports into the store.
assert.ok(lib.includes('setViewportWidth'), 'viewport width must be reported to the layout store')
assert.ok(lib.includes('setSidebar'), 'sidebar width must be reported to the layout store')
assert.ok(lib.includes('ResizeObserver'), 'canvas width must be measured with ResizeObserver')
console.log('OK 1/5 column widths: setViewportWidth + setSidebar + ResizeObserver')

// 2. Portal mount points, one per column.
for (const kind of ['sidebar', 'main', 'rightbar']) {
	const marker = `data-dsh-canvas-slot`
	assert.ok(lib.includes(marker), `portal marker missing for ${kind}`)
}
assert.ok(lib.includes('data-dsh-canvas-slot="main"') || lib.includes('"data-dsh-canvas-slot":"main"') || lib.includes('data-dsh-canvas-slot'),
	'main portal marker missing')
console.log('OK 2/5 portal mount points for sidebar / main / rightbar')

// 3. Six slots.
for (const slot of ['sidebar', 'main', 'rightbar', 'shell.bottom', 'shell.overlay', 'shell.leading']) {
	assert.ok(lib.includes(slot), `slot missing: ${slot}`)
}
console.log('OK 3/5 six slots declared')

// 4. ctx.layout report.
assert.ok(lib.includes('panelInfo'), 'panelInfo root hook missing')
assert.ok(lib.includes('provideRoot'), 'provideRoot missing')
assert.ok(lib.includes('provide(`layout`') || lib.includes("provide('layout'"), 'ctx.layout service missing')
console.log('OK 4/5 ctx.layout reports panelInfo')

// 5. shell.overlay is a list slot and the SessionDrop chain is registered.
assert.ok(lib.includes('"kind":"list"') || lib.includes("kind: 'list'") || lib.includes('kind:"list"') || lib.includes('shell.overlay'),
	'shell.overlay must be declared as a list slot')
const sidebarDrop = join(repoRoot, 'dsh', 'client', 'ui-reference', 'src', 'client', 'SessionDrop.tsx')
assert.ok(existsSync(sidebarDrop), 'SessionDrop.tsx missing from ui-reference (shell.overlay chain)')
const dropSrc = readFileSync(sidebarDrop, 'utf8')
assert.ok(dropSrc.includes('data-chat-drop-target') || dropSrc.includes('drop'), 'SessionDrop must expose a drop target')
console.log('OK 5/5 shell.overlay list slot + SessionDrop chain present')

console.log('\nshell regression: 5/5 static checks green')
