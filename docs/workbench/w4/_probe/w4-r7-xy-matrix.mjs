// W4-INSPECT-R7 #3: full XY cross-product for groupCounts.
// Priority (task book): Conflict(U) > ?? > R > C > D > A > M/T > Other.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const { groupCounts } = await import(pathToFileURL(join(root, 'dsh-ide-plugin', 'agent', 'tools.js')).href)

const ALPHA = [' ', 'M', 'A', 'D', 'R', 'C', 'T', 'U', '?', '!', 'X']
const CONFLICT_EXACT = new Set(['DD', 'AA', 'AU', 'UA', 'DU', 'UD'])

/** Reference oracle derived ONLY from the task book table (independent of tools.js). */
function expected(X, Y) {
  const xy = X + Y
  if (X === 'U' || Y === 'U' || CONFLICT_EXACT.has(xy)) return 'Conflict'
  if (xy === '??') return 'Untracked'
  if (X === 'R' || Y === 'R') return 'Renamed'
  if (X === 'C' || Y === 'C') return 'Copied'
  if (X === 'D' || Y === 'D') return 'Deletion'
  if (X === 'A' || Y === 'A') return 'Addition'
  if (X === 'M' || Y === 'M' || X === 'T' || Y === 'T') return 'Modification'
  return 'Other'
}

const mismatches = []
let fed = 0
for (const X of ALPHA) {
  for (const Y of ALPHA) {
    const xy = X + Y
    const groups = groupCounts(`${xy} file.txt`)
    fed += 1
    if (groups.length === 0) { mismatches.push([xy, '(no group)', expected(X, Y)]); continue }
    if (groups.length > 1) { mismatches.push([xy, `multi:${groups.map(g => g.label).join('+')}`, expected(X, Y)]); continue }
    if (groups[0].label !== expected(X, Y)) mismatches.push([xy, groups[0].label, expected(X, Y)])
  }
}

// ---- explicitly required combinations (task book + lead's extra list) ----
const REQUIRED = {
  '??': 'Untracked', '!!': 'Other', ' M': 'Modification', 'M ': 'Modification', MM: 'Modification',
  'A ': 'Addition', ' A': 'Addition', 'D ': 'Deletion', ' D': 'Deletion',
  'R ': 'Renamed', ' R': 'Renamed', RM: 'Renamed', 'C ': 'Copied', ' C': 'Copied',
  AA: 'Conflict', DD: 'Conflict', UU: 'Conflict', AU: 'Conflict', UA: 'Conflict',
  DU: 'Conflict', UD: 'Conflict', ' T': 'Modification', 'T ': 'Modification', MT: 'Modification',
}
for (const [xy, label] of Object.entries(REQUIRED)) {
  const groups = groupCounts(`${xy} x`)
  const got = groups.map(g => g.label).join('+') || '(none)'
  assert.equal(got, label, `required ${JSON.stringify(xy)} → ${label}, got ${got}`)
}

// ---- multi-line aggregation, CRLF, blank lines, short lines ----
assert.deepEqual(groupCounts('DD a\r\nUU b\r\n'), [{ label: 'Conflict', count: 2 }], 'CRLF tolerated')
assert.deepEqual(groupCounts('\n\n?? a\n\n'), [{ label: 'Untracked', count: 1 }], 'blank lines skipped')
assert.deepEqual(groupCounts('M'), [], 'single-char line skipped (no XY)')
assert.deepEqual(groupCounts(' '), [], 'space-only line skipped')
assert.deepEqual(groupCounts('?? a\n M b\n!! c\n'), [
  { label: 'Untracked', count: 1 },
  { label: 'Modification', count: 1 },
  { label: 'Other', count: 1 },
], 'group order follows first appearance')
assert.deepEqual(groupCounts(null), [], 'null → no groups')
assert.deepEqual(groupCounts(undefined), [], 'undefined → no groups')
// NOTE: String(12345) = '12345' has length >= 2, so the first two chars '12' are
// read as an XY pair and fall through to Other. Recorded, not asserted as ideal.
const numericInput = groupCounts(12345)
console.log(`numeric input (12345) → ${JSON.stringify(numericInput)} (no throw; falls to Other via String(12345))`)
assert.equal(Array.isArray(numericInput), true, 'number input must not throw')
assert.equal(Array.isArray(groupCounts({})), true, 'object input must not throw')
console.log(`object input ({}) → ${JSON.stringify(groupCounts({}))} (no throw)`)

// ---- `!!` (ignored) sanity: must NOT be swallowed by another bucket ----
const ignored = groupCounts('!! build/\n!! dist/\n')
assert.deepEqual(ignored, [{ label: 'Other', count: 2 }], '`!!` (ignored) lands in Other, not Conflict/Untracked')

console.log(`XY matrix: fed ${fed} combos (${ALPHA.length}x${ALPHA.length}); mismatches ${mismatches.length}`)
if (mismatches.length > 0) {
  console.log('MISMATCH\tXY\tgot\texpected')
  for (const [xy, got, exp] of mismatches) console.log(`MISMATCH\t${JSON.stringify(xy)}\t${got}\t${exp}`)
}
console.log(`required ${Object.keys(REQUIRED).length} combos all matched; ignored(!!)→Other confirmed`)
console.log(`OK xy classification: ${fed - mismatches.length}/${fed} combos match the task-book oracle`)
process.exitCode = mismatches.length === 0 ? 0 : 2
