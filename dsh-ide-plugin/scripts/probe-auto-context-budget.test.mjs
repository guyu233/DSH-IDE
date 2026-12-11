#!/usr/bin/env node
/**
 * WI-038: bound the auto-context token/context footprint.
 *
 * Feeds pathological editor snapshots through formatContextSnapshot and checks
 * both per-field/list caps and the final total cap. Malformed snapshots must
 * never throw.
 */
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { formatContextSnapshot } = await import(pathToFileURL(join(root, 'agent', 'auto-context.mjs')).href)
const long = 'x'.repeat(5000)
const snap = {
	activeFile: long,
	lastEditedPath: long,
	cursor: { line: 9, column: 7 },
	selection: { startLine: 1, startColumn: 2, endLine: 3, endColumn: 4 },
	openEditors: Array.from({ length: 100 }, (_, i) => `${long}-editor-${i}`),
	folders: Array.from({ length: 20 }, (_, i) => `${long}-folder-${i}`),
}
const out = formatContextSnapshot(snap, long)
assert.ok(out.length <= 2000, `snapshot must stay <=2000 chars (got ${out.length})`)
const editorsLine = out.split('\n').find(line => line.startsWith('Open editors: ')) ?? ''
const foldersLine = out.split('\n').find(line => line.startsWith('Folders: ')) ?? ''
assert.ok(editorsLine, 'open editors line present')
assert.ok(foldersLine, 'folders line present')
assert.ok(editorsLine.slice('Open editors: '.length).split(', ').length <= 8, 'at most 8 open editors')
assert.ok(foldersLine.slice('Folders: '.length).split(' | ').length <= 4, 'at most 4 folders')

for (const bad of [undefined, null, '', 0, [], { openEditors: null, folders: undefined },
	{ activeFile: 42, lastEditedPath: null, openEditors: [undefined, null, 7], folders: [null, 3] }]) {
	assert.doesNotThrow(() => formatContextSnapshot(bad), 'malformed snapshots must not throw')
}

console.log(`OK auto-context budget: ${out.length} chars, 8 open editors, 4 folders`)
