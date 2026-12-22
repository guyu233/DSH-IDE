#!/usr/bin/env node
/**
 * G6 / M4 — Tab multiline setting gates first-line settle + truncate.
 * docs/DSH-IDE-编辑器耦合.md §8.2
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const src = readFileSync(
	join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/ai/dshInlineCompletions.contribution.ts'),
	'utf8',
)

assert.match(src, /dsh\.editor\.tabCompletion\.allowMultiline/, 'G6 registers allowMultiline setting')
assert.match(src, /default: false/, 'G6 default preserves single-line Tab')
assert.match(
	src,
	/const allowMultiline = this\.configuration\.getValue<boolean>\('dsh\.editor\.tabCompletion\.allowMultiline'\) === true/,
	'G6 reads allowMultiline in provideInlineCompletions',
)
assert.match(src, /if \(!allowMultiline\) \{[\s\S]*firstNl/, 'G6 truncates to first line only when multiline off')
assert.match(
	src,
	/if \(allowMultiline\) \{[\s\S]*lines\.length >= 4/,
	'G6 multiline early-settle uses block heuristic, not first newline',
)

console.log('OK G6 tab multiline: setting + gated first-line settle/truncate')
