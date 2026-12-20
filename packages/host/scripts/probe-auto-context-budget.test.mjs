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
assert.ok(out.length <= 720, `snapshot must stay <=720 chars (got ${out.length})`)
// List caps are asserted on readable (untruncated) inputs; the pathological
// snapshot above only has to stay inside the total cap.
const editorsOut = formatContextSnapshot({ openEditors: Array.from({ length: 100 }, (_, i) => `editor-${i}.ts`) })
const editorsLine = editorsOut.split('\n').find(line => line.startsWith('Open editors: ')) ?? ''
assert.ok(editorsLine, 'open editors line present')
assert.ok(editorsLine.slice('Open editors: '.length).split(', ').length <= 4, 'at most 4 open editors')
const foldersOut = formatContextSnapshot({ folders: Array.from({ length: 20 }, (_, i) => `/folder-${i}`) })
const foldersLine = foldersOut.split('\n').find(line => line.startsWith('Folders: ')) ?? ''
assert.ok(foldersLine, 'folders line present')
assert.ok(foldersLine.slice('Folders: '.length).split(' | ').length <= 2, 'at most 2 folders')

for (const bad of [undefined, null, '', 0, [], { openEditors: null, folders: undefined },
	{ activeFile: 42, lastEditedPath: null, openEditors: [undefined, null, 7], folders: [null, 3] }]) {
	assert.doesNotThrow(() => formatContextSnapshot(bad), 'malformed snapshots must not throw')
}

// ---- WI-046: the total cap and its `…(truncated)` branch must be REACHABLE ---
// Stage-5 caps (160 / 80 / 4 / 2) pin the widest legal snapshot at 873
// chars: header 16 + 160 + 160 + selection 20 + editors 340 + folders 172
// + 5 newlines. With CONTEXT_TOTAL_LIMIT = 720 that ceiling still necessarily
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
assert.ok(widestOut.length <= 720, `truncated output must honour the cap (got ${widestOut.length})`)
assert.equal(widestOut.length, 720, 'truncated output fills the cap exactly')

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

// ---- Stage-5: active file is not repeated in Open editors; typical stays short ----
const activePath = 'packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts'
const deduped = formatContextSnapshot({ activeFile: activePath, cursor: { line: 76, column: 18 }, openEditors: [activePath, 'scripts/dsh-opt-baseline.mjs'] })
const dedupedLine = deduped.split('\n').find(line => line.startsWith('Open editors: ')) ?? ''
assert.ok(!dedupedLine.includes('dshCapabilityHandlers.ts'), 'active file must not be duplicated in Open editors')
assert.ok(dedupedLine.includes('scripts/dsh-opt-baseline.mjs'), 'other open editors remain listed')
const typicalOut = formatContextSnapshot({ activeFile: activePath, cursor: { line: 76, column: 18 }, selection: { startLine: 76, startColumn: 1, endLine: 90, endColumn: 2 }, openEditors: [activePath, 'packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts', 'packages/host/src/adapters/dsh-channel/auto-context.ts', 'packages/host/src/adapters/dsh-channel/agent-tools.ts', 'scripts/dsh-opt-baseline.mjs'], folders: [{ path: 'd:\\DSH-IDE' }] })
assert.ok(typicalOut.length <= 400, `typical snapshot must stay <=400 chars / 100 tokens (got ${typicalOut.length})`)

console.log(`OK auto-context budget: ${out.length} -> ${widestOut.length} chars (truncated), 4 open editors, 2 folders, junk slots preserved, typical ${typicalOut.length} chars`)
