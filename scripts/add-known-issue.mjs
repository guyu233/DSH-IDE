/**
 * Append one row to the problem ledger, refusing any id that already exists.
 *
 * Why: `docs/known-issues.md` is the single authority for problem state, and it
 * has been written by hand. Measured 2026-12-13: AL-041 was silently replaced
 * by a row for a different subject — a replace-style write with no guard, and
 * no gate noticed, because nothing checked identity.
 *
 * This tool only ever *inserts*:
 *   1. it greps the whole file for the id as a whole token and exits 1 when the
 *      id is already there (printing every line it appears on);
 *   2. it appends the row to the end of the target table (or the block to the
 *      end of the file) — never into the middle of existing content;
 *   3. it re-reads the result and asserts the id occurs exactly once.
 *
 * Usage:
 *   node scripts/add-known-issue.mjs --id D-04 --row "| D-04 | ... |"
 *   node scripts/add-known-issue.mjs --id D-04 --row "| D-04 | ... |" --table "| ID | 来源 |" --dry-run
 *   node scripts/add-known-issue.mjs --id DSH-015 --block-file .build/dsh-015.md
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const ledgerPath = join(repoRoot, 'docs', 'known-issues.md')
const dryRun = process.argv.includes('--dry-run')

function arg(name, fallback) {
	const index = process.argv.indexOf(name)
	return index >= 0 && process.argv[index + 1] !== undefined ? process.argv[index + 1] : fallback
}

function fail(message) {
	console.error(`add-known-issue: ${message}`)
	process.exit(1)
}

const id = arg('--id', '')
if (!/^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/.test(id)) fail('--id must look like D-04 / DSH-015 / AL-043')
const row = arg('--row', '')
const tableHeader = arg('--table', '| ID | 来源 |')
const blockFile = arg('--block-file', '')
if ((row === '') === (blockFile === '')) fail('pass exactly one of --row or --block-file')

if (!existsSync(ledgerPath)) fail(`missing ${ledgerPath}`)
const text = readFileSync(ledgerPath, 'utf8')
const lines = text.split('\n')

/**
 * Match the id where it *defines* a record: as the first cell of a table row
 * (`| D-04 | ...`) or a section heading (`### D-04 · ...`). Mentions in other
 * rows' relation columns (`| ... | D-04 | ...`) are references, not definitions —
 * matching those would refuse a legitimate new row whose id is already cited.
 * The cell delimiter after the id keeps `D-04` from firing on `D-040`.
 */
const escaped = id.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
const idPattern = new RegExp(`^\\|\\s*${escaped}\\s*\\||^#{2,4}\\s*${escaped}(?![A-Za-z0-9-])`)

const existing = []
for (let i = 0; i < lines.length; i++) {
	if (idPattern.test(lines[i])) existing.push(i + 1)
}
if (existing.length > 0) {
	console.error(`add-known-issue: ${id} already exists at ${existing.map((n) => `:${n}`).join(', ')} — refusing to write`)
	console.error('  the ledger is append-only through this tool; edit the existing row in place, or pick a new id')
	process.exit(1)
}

let insertAt
let block
if (row !== '') {
	if (!row.startsWith(`| ${id} |`)) fail(`--row must start with "| ${id} |"`)
	const headerIndex = lines.findIndex((line) => line.includes(tableHeader))
	if (headerIndex < 0) fail(`no table header containing ${JSON.stringify(tableHeader)}`)
	const headerCells = lines[headerIndex].split('|').length
	const rowCells = row.split('|').length
	if (headerCells !== rowCells) fail(`row has ${rowCells - 2} cells, header has ${headerCells - 2}`)
	let last = headerIndex + 1
	// header + separator, then the contiguous run of rows
	while (last + 1 < lines.length && lines[last + 1].startsWith('|')) last++
	insertAt = last + 1
	block = [row]
} else {
	const source = join(repoRoot, blockFile)
	if (!existsSync(source)) fail(`missing --block-file ${blockFile}`)
	block = readFileSync(source, 'utf8').replace(/\s+$/, '').split('\n')
	insertAt = lines.length
	while (insertAt > 0 && lines[insertAt - 1].trim() === '') insertAt--
	block = ['', ...block]
}

const next = [...lines.slice(0, insertAt), ...block, ...lines.slice(insertAt)]
const nextText = next.join('\n')

const occurrences = nextText.split('\n').filter((line) => idPattern.test(line)).length
if (occurrences !== 1) fail(`after insert ${id} occurs ${occurrences} times — aborting`)

if (dryRun) {
	console.log(`dry-run: would insert ${block.length} line(s) at :${insertAt + 1}`)
	console.log(block.join('\n'))
	process.exit(0)
}

const temp = `${ledgerPath}.tmp`
writeFileSync(temp, nextText, 'utf8')
renameSync(temp, ledgerPath)
console.log(`added ${id} at docs/known-issues.md:${insertAt + 1} (occurrences after write: 1)`)
console.log('  next: `git diff --numstat docs/known-issues.md` should show only added lines')
