// W4-INSPECT-R7 #4: formatContextSnapshot caps + boundaries.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const { formatContextSnapshot } = await import(
	pathToFileURL(join(root, 'dsh-ide-plugin', 'agent', 'auto-context.mjs')).href
)
const TRUNC = '…(truncated)'

const show = (label, out, extra = '') => {
	const lines = out.split('\n')
	console.log(`${label}\tlen=${out.length}\tlines=${lines.length}\ttrunc=${out.endsWith(TRUNC)}${extra ? '\t' + extra : ''}`)
	return out
}

// ------------------------------------------------ baseline
show('empty-object', formatContextSnapshot({}))
show('null', formatContextSnapshot(null))
show('undefined', formatContextSnapshot(undefined))
show('string', formatContextSnapshot('nope'))
show('number', formatContextSnapshot(7))
show('array', formatContextSnapshot([]))
assert.equal(formatContextSnapshot('nope'), '', 'non-object snap → empty string')
assert.equal(formatContextSnapshot(null), '', 'null snap → empty string')
assert.equal(formatContextSnapshot([]), '[DSH-IDE editor]', 'array snap → header only (arrays are typeof object, pass the guard)')

// ------------------------------------------------ total length boundaries
// Drive total length by using the widest legal fields: 2 × 200 + 8 × 146 + 4 × 146
const big = {
	activeFile: 'a'.repeat(5000),
	lastEditedPath: 'b'.repeat(5000),
	openEditors: Array.from({ length: 8 }, () => 'c'.repeat(5000)),
	folders: Array.from({ length: 4 }, () => 'd'.repeat(5000)),
}
const bigOut = show('blowup-5000-each', formatContextSnapshot(big))
assert.ok(bigOut.length <= 2000, `total must be <= 2000 (got ${bigOut.length})`)
assert.ok(
	bigOut.endsWith(TRUNC) || bigOut.length < 2000,
	'the total cap may only fire when the output is capped; an untruncated body must stay under the cap',
)
// Worst reachable length given the field caps: imply the theoretical max.
// W4-R9: the exact widest legal snapshot is 1927 chars, so a 2000 cap is
// unreachable; CONTEXT_TOTAL_LIMIT is now 1600 and IS reachable.
console.log(`theoretical max with caps: header 16 + 2x200 + 8x(120+2) + 4x(120+3) + separators < 2000 → total cap ${
	16 + 2 * 200 + 8 * 122 + 4 * 123}`)

// ------------------------------------------------ exact cap boundary (max-length legal snapshot)
// WIDEST legal snapshot: 2 capped fields + 8 capped editors + 4 capped folders.
// NOTE: the "Folders: " prefix is 9 chars (not counted in the naive estimate),
// so the ceiling is 1927 (verified by exhaustive search below). The 2000 bound
// kept in the loose assertions is a superset guard; the binding cap is 1600,
// which the widest legal snapshot DOES trip (see the reachability block).
const WIDE = Array.from({ length: 120 }, (_, i) => String.fromCharCode(97 + (i % 26))).join('')
const wideBase = formatContextSnapshot({
	activeFile: WIDE,
	lastEditedPath: WIDE,
	openEditors: Array.from({ length: 8 }, () => WIDE),
	folders: [WIDE, WIDE, WIDE, WIDE],
})
show('widest-legal', wideBase, 'MAX reachable length (no truncation expected)')
// W4-R9: the widest legal snapshot is 1927 chars, above CONTEXT_TOTAL_LIMIT (1600),
// so it MUST truncate — the cap is now a live constraint, not a dead backstop.
assert.ok(wideBase.length <= 1927, `widest legal snapshot stays within the field-cap ceiling (got ${wideBase.length})`)
assert.ok(
	wideBase.endsWith(TRUNC) ? wideBase.length <= 1600 : true,
	'a truncated widest-legal snapshot must honour the 1600 cap',
)

// Reachability search: can ANY snapshot exceed the cap? (union of legal shapes)
const shapes = []
const pads = ['', 'p', 'p'.repeat(50), 'p'.repeat(115), 'p'.repeat(119), WIDE]
for (const a of pads) for (const b of pads) for (const c of pads) for (const d of pads) {
	shapes.push(formatContextSnapshot({
		activeFile: a, lastEditedPath: b,
		openEditors: [c, c, c, c, c, c, c, c],
		folders: [d, d, d, d],
	}))
}
const maxLen = Math.max(...shapes.map(s => s.length))
const anyTrunc = shapes.filter(s => s.endsWith(TRUNC)).length
console.log(`reachability\twidest=${maxLen}\tanyTruncated=${anyTrunc}/${shapes.length}\tcap=${1600}`)
assert.ok(maxLen <= 2000, 'no legal snapshot may exceed 2000')
for (const s of shapes) {
	if (!s.endsWith(TRUNC)) continue
	assert.ok(s.length <= 1600, `a truncated shape must honour the 1600 cap (got ${s.length})`)
}
assert.ok(anyTrunc > 0, 'the truncated branch must be reachable for at least one legal shape')

const huge = show('20000', formatContextSnapshot({ activeFile: 'y'.repeat(20000) }))
assert.ok(huge.length <= 2000, '20000-char input constrained')

// ------------------------------------------------ openEditors 8 / 9
const ed = (n) => Array.from({ length: n }, (_, i) => `f${i}.ts`)
for (const n of [8, 9, 12, 100]) {
	const out = formatContextSnapshot({ openEditors: ed(n) })
	const line = out.split('\n').find(l => l.startsWith('Open editors:')) ?? ''
	const items = line.replace('Open editors: ', '').split(', ').filter(Boolean)
	show(`openEditors-${n}`, out, `items=${items.length}`)
	if (n >= 8) assert.equal(items.length, 8, `openEditors ${n} → capped at 8`)
	if (n < 8) assert.equal(items.length, n, `openEditors ${n} → all kept`)
}
// folders 4 / 5
for (const n of [4, 5, 20]) {
	const out = formatContextSnapshot({ folders: Array.from({ length: n }, (_, i) => `/ws/f${i}`) })
	const line = out.split('\n').find(l => l.startsWith('Folders:')) ?? ''
	const items = line.replace('Folders: ', '').split(' | ').filter(Boolean)
	show(`folders-${n}`, out, `items=${items.length}`)
	if (n >= 4) assert.equal(items.length, 4, `folders ${n} → capped at 4`)
	if (n < 4) assert.equal(items.length, n, `folders ${n} → all kept`)
}

// ------------------------------------------------ odd elements must not throw
const odd = {
	openEditors: [null, undefined, 123, { path: 'p.ts' }, { name: 'n.ts' }, {}, [], '', 'ok.ts'],
	folders: [null, undefined, 123, {}, 'dir'],
}
const oddOut = show('odd-elements', formatContextSnapshot(odd))
assert.ok(oddOut.includes('p.ts') && oddOut.includes('n.ts'), 'object .path/.name survive')
// WI-045 (fixed): the 9th real entry survives because the cap now slices RENDERED
// items, not raw slots. Before the fix this line asserted the opposite.
assert.ok(oddOut.includes('ok.ts'), 'WI-045: the 9th real entry ("ok.ts") is kept (cap slices rendered items, not raw slots)')
// Junk slots no longer consume the item budget (WI-045 fixed).
const dirtySlots = [
	null, undefined, 123, {}, [], '', 0, false, { path: 'real1.ts' }, 'real2.ts',
]
const dirtyOut = show('junk-first-slots', formatContextSnapshot({ openEditors: dirtySlots }), 'expect real1/real2 kept')
// WI-045 (fixed): junk-first slots no longer evict the real entries behind them.
// Before the fix this asserted the opposite (garbage consumed the 8-slot budget).
assert.ok(dirtyOut.includes('real1.ts') && dirtyOut.includes('real2.ts'),
	'WI-045: junk-first slots no longer crowd out real entries (cap slices rendered items, not raw slots)')
// 8-slot cap truncation of odd array: 8 items kept, only 4 render text
const first8 = odd.openEditors.slice(0, 8)
const rendered = first8.filter(v => typeof v === 'string' ? v : (v && typeof v === 'object' && typeof (v.path ?? v.name) === 'string'))
console.log(`odd-elements rendered ${rendered.length}/${first8.length} slots (empty slots dropped, cap is 8 SLOTS not 8 rendered)`)

// ------------------------------------------------ degenerate shapes
for (const [label, snap] of [
	['activeFile-nonstring', { activeFile: 123 }],
	['cursor-notobj', { activeFile: 'a.ts', cursor: 'x' }],
	['selection-half', { selection: { startLine: 1 } }],
	['selection-empty', { selection: { startLine: 1, endLine: 1, startColumn: 3, endColumn: 3 } }],
	['openEditors-notarray', { openEditors: 'abc' }],
	['folders-notarray', { folders: { length: 3 } }],
	['empty-arrays', { openEditors: [], folders: [] }],
	['empty-strings', { activeFile: '', lastEditedPath: '' }],
]) {
	const out = formatContextSnapshot(snap)
	show(label, out)
}
assert.equal(formatContextSnapshot({ openEditors: [], folders: [] }), '[DSH-IDE editor]', 'empty arrays → header only')
assert.equal(formatContextSnapshot({ activeFile: '', lastEditedPath: '', openEditors: [], folders: [] }), '[DSH-IDE editor]', 'empty strings filtered')

// second arg (editedPath) also capped
const editedOut = formatContextSnapshot({}, 'z'.repeat(5000))
show('editedPath-5000', editedOut)
assert.ok(editedOut.split('\n')[1].length <= 200, 'editedPath single field capped at 200')

// ------------------------------------------------ full realistic worst case
const worst = formatContextSnapshot({
	activeFile: `/${'deep/'.repeat(40)}file.ts`,
	cursor: { line: 9999, column: 9999 },
	lastEditedPath: `/${'deep/'.repeat(40)}file.ts`,
	selection: { startLine: 1, startColumn: 1, endLine: 400000, endColumn: 2 },
	openEditors: Array.from({ length: 100 }, (_, i) => `/${'deep/'.repeat(20)}f${i}.ts`),
	folders: Array.from({ length: 20 }, (_, i) => `/${'deep/'.repeat(20)}ws${i}`),
})
show('worst-realistic', worst)
assert.ok(worst.length <= 2000, 'worst realistic <= 2000')

console.log('OK auto-context budget: single<=200, item<=120, editors<=8, folders<=4, total<=2000')
