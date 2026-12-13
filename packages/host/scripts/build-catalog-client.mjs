#!/usr/bin/env node
/**
 * Split / rebuild `catalog/client.js` from ordered source fragments (plan R-11).
 *
 * The file must stay a single self-executing script: DSH's plugin loader
 * (`packages/client/modules/src/index.ts`) takes ONE path from
 * `exports["./client"]`, reads the whole file and injects it as a combo script.
 * An ES module would need a different loader (`type="module"` + async semantics),
 * which is out of scope. So the split is at BUILD time: sources live as fragments,
 * `client.js` becomes a generated artifact, and the output must be byte-identical
 * to what was there before.
 *
 * Seams (owner ruling BLOCK-02 "D") were MEASURED, not guessed: every boundary
 * sits on a top-level declaration's first line. The fragment names and order live
 * in SEAMS below — deliberately NOT written into the sources, because a heading
 * comment would change the bytes and break the zero-diff acceptance.
 *
 *   mode=assert (default): rebuild from fragments and compare bytes with the
 *                          current client.js. Writes nothing. Exits 1 on mismatch.
 *   mode=extract:          (one-shot bootstrap) split the current client.js into
 *                          fragments. Refuses to overwrite existing fragments
 *                          unless --force.
 *   mode=write:            rebuild client.js from fragments.
 *
 * Joining rule: fragments are whole lines WITHOUT their trailing newline, joined
 * with a single `\n`, plus a trailing `\n`. The file is pure LF (verified: CRLF 0,
 * lone CR 0), so this reproduces it exactly.
 *
 * Usage:
 *   node scripts/build-catalog-client.mjs                 # assert (zero diff)
 *   node scripts/build-catalog-client.mjs --extract       # bootstrap split
 *   node scripts/build-catalog-client.mjs --write         # regenerate client.js
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
// `here` is <repo>/packages/host/scripts → the catalog lives one level up.
const pluginRoot = join(here, '..')
const catalogDir = join(pluginRoot, 'catalog')
const fragmentDir = join(catalogDir, 'src')
const target = join(catalogDir, 'client.js')

/** Ordered seam table. `start` is the 1-based first line of the fragment. */
const SEAMS = [
	{ file: '00-prelude.js', start: 1 },
	{ file: '10-i18n.js', start: 54 },
	{ file: '20-workspace-launch.js', start: 135 },
	{ file: '30-catalog-ui.js', start: 329 },
	{ file: '40-composer.js', start: 859 },
	{ file: '50-face-dnd.js', start: 1366 },
	{ file: '60-bridge-apply.js', start: 1764 },
]

const mode = process.argv.includes('--extract')
	? 'extract'
	: process.argv.includes('--write')
		? 'write'
		: 'assert'
const force = process.argv.includes('--force')

function fail(message) {
	console.error(`build-catalog-client: ${message}`)
	process.exit(1)
}

/** Split file text into lines WITHOUT their newline, and report the ending style. */
function toLines(text) {
	if (text.includes('\r')) fail('client.js contains CR — seam assumption (pure LF) is violated')
	const lines = text.split('\n')
	const trailingNewline = lines.length > 0 && lines[lines.length - 1] === ''
	if (trailingNewline) lines.pop()
	return { lines, trailingNewline }
}

if (mode === 'extract') {
	if (!existsSync(target)) fail(`target not found: ${target}`)
	const { lines, trailingNewline } = toLines(readFileSync(target, 'utf8'))
	mkdirSync(fragmentDir, { recursive: true })

	if (!force) {
		for (const seam of SEAMS) {
			const path = join(fragmentDir, seam.file)
			if (existsSync(path)) fail(`fragment already exists: ${path} (use --force to overwrite)`)
		}
	}

	for (let i = 0; i < SEAMS.length; i++) {
		const from = SEAMS[i].start // 1-based
		const to = i + 1 < SEAMS.length ? SEAMS[i + 1].start - 1 : lines.length // inclusive, 1-based
		const body = lines.slice(from - 1, to)
		writeFileSync(join(fragmentDir, SEAMS[i].file), body.join('\n'), 'utf8')
		console.log(`${SEAMS[i].file}: lines ${from}-${to} (${body.length} lines)`)
	}

	// The trailing newline belongs to the assembly, not to a fragment.
	if (!trailingNewline) fail('client.js has no trailing newline; the rebuild rule assumes one')
	console.log(`extracted ${SEAMS.length} fragments into ${fragmentDir}`)
	process.exit(0)
}

// rebuild (assert | write)
for (const seam of SEAMS) {
	const path = join(fragmentDir, seam.file)
	if (!existsSync(path)) fail(`missing fragment: ${path} (run --extract once to bootstrap)`)
}
const assembled = `${SEAMS.map((seam) => readFileSync(join(fragmentDir, seam.file), 'utf8')).join('\n')}\n`

if (mode === 'write') {
	writeFileSync(target, assembled, 'utf8')
	console.log(`wrote ${target} from ${SEAMS.length} fragments`)
	process.exit(0)
}

// assert: byte-for-byte comparison against the current artifact
const current = readFileSync(target, 'utf8')
if (current === assembled) {
	console.log(`OK catalog/client.js matches ${SEAMS.length} fragments byte-for-byte (${Buffer.byteLength(assembled)} B)`)
	process.exit(0)
}

const a = toLines(current).lines
const b = toLines(assembled).lines
let firstDiff = -1
for (let i = 0; i < Math.max(a.length, b.length); i++) {
	if (a[i] !== b[i]) {
		firstDiff = i + 1
		break
	}
}
console.error(
	`client.js differs from fragment assembly — first mismatch at line ${firstDiff} ` +
		`(${Buffer.byteLength(current)} B on disk vs ${Buffer.byteLength(assembled)} B assembled)`,
)
process.exit(1)
