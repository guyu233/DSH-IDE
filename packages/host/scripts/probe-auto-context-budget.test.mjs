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
const { formatContextSnapshot } = await import(pathToFileURL(join(root, 'src', 'adapters', 'dsh-channel', 'auto-context.ts')).href)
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
assert.ok(out.length <= 1600, `snapshot must stay <=1600 chars (got ${out.length})`)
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

// ---- WI-046: the total cap and its `…(truncated)` branch must be REACHABLE ---
// The field caps (200 / 120 / 8 / 4) pin the widest legal snapshot at 1927
// chars: header 16 + 200 + 200 + selection 20 + editors 988 + folders 498
// + 5 newlines. With CONTEXT_TOTAL_LIMIT = 1600 that ceiling necessarily
// truncates, so a widest-legal snapshot is a *guaranteed* reachability driver —
// nothing pathological is needed, and the branch cannot become dead code while
// the cap stays below the field-cap ceiling.
const TRUNCATED = '…(truncated)'
const widest = {
	activeFile: 'a'.repeat(200),
	lastEditedPath: 'b'.repeat(200),
	selection: { startLine: 1, startColumn: 2, endLine: 3, endColumn: 4 },
	openEditors: Array.from({ length: 8 }, () => 'e'.repeat(120)),
	folders: Array.from({ length: 4 }, () => 'f'.repeat(120)),
}
const widestOut = formatContextSnapshot(widest)
assert.ok(widestOut.endsWith(TRUNCATED), `widest legal snapshot must truncate (got ${widestOut.length} chars)`)
assert.ok(widestOut.length <= 1600, `truncated output must honour the cap (got ${widestOut.length})`)
assert.equal(widestOut.length, 1600, 'truncated output fills the cap exactly')

// ---- WI-045: junk slots must not crowd out real entries ---------------------
// The original defect sliced raw slots BEFORE filtering, so leading garbage
// consumed the item budget and evicted the real paths behind it.
for (const [dirty, kept] of [
	[[null, null, { path: 'real1.ts' }, 'real2.ts'], ['real1.ts', 'real2.ts']],
	[[null, undefined, 123, {}, [], '', 0, false, { path: 'real1.ts' }, 'real2.ts'], ['real1.ts', 'real2.ts']],
]) {
	const dirtyOut = formatContextSnapshot({ openEditors: dirty })
	for (const entry of kept) {
		assert.ok(dirtyOut.includes(entry), `junk-first slots must preserve ${entry}: ${JSON.stringify(dirtyOut)}`)
	}
}
assert.match(
	formatContextSnapshot({ folders: [null, null, { path: '/a' }, '/b', {}, ''] }),
	/Folders: \/a \| \/b$/,
	'junk-first folder slots preserve both real folders, in order',
)

console.log(`OK auto-context budget: ${out.length} -> ${widestOut.length} chars (truncated), 8 open editors, 4 folders, junk slots preserved`)
