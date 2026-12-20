#!/usr/bin/env node
/**
 * G14 height axis: the AuxBar Chat ViewPane must not reuse the conversation
 * WIDTH floor as its body minimum.
 *
 * A ViewPane's `minimumBodySize` is measured along its layout axis — height in
 * the vertical Auxiliary Bar, width in a horizontal Panel. Assigning the 360px
 * width constant made the vertical pane inherit a 360px minimum HEIGHT, so at
 * short window heights the pane overflowed its scrollable host and pushed the
 * composer out of reach. The body minimum must be orientation-aware: a small
 * height floor in the AuxBar; the width floor stays with `layoutSplit` / the
 * AuxBar width policy.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const pane = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshChatViewPane.ts'), 'utf8')
const layout = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshShell/common/dshSidebarLayout.ts'), 'utf8')

// A dedicated, small height floor exists and is distinct from the width floor.
assert.match(layout, /export const DSH_CHAT_MIN_HEIGHT\s*=\s*\d+/, 'DSH_CHAT_MIN_HEIGHT must be defined')
const heightFloor = Number(layout.match(/DSH_CHAT_MIN_HEIGHT\s*=\s*(\d+)/)[1])
const widthFloor = Number(layout.match(/DSH_CHAT_MIN_WIDTH\s*=\s*(\d+)/)[1])
assert.ok(heightFloor < widthFloor, 'height floor must be smaller than the width floor (vertical pane shrinks with host)')
assert.ok(heightFloor <= 200, 'height floor must stay small enough to fit short AuxBar heights')

// The pane sets minimumBodySize by orientation, never the bare width constant.
assert.match(
	pane,
	/this\.minimumBodySize\s*=\s*this\.orientation\s*===\s*Orientation\.VERTICAL\s*\?\s*DSH_CHAT_MIN_HEIGHT\s*:\s*DSH_CHAT_MIN_WIDTH/,
	'minimumBodySize must be orientation-aware (height floor in vertical AuxBar)',
)
assert.doesNotMatch(
	pane,
	/this\.minimumBodySize\s*=\s*DSH_CHAT_MIN_WIDTH\s*;/,
	'minimumBodySize must not be the bare width constant (forces a 360px height floor)',
)

console.log('OK G14 height: AuxBar chat pane body minimum is orientation-aware (height floor ' + heightFloor + ' < width ' + widthFloor + ')')
