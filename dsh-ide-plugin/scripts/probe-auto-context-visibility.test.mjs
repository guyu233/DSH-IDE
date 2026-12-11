#!/usr/bin/env node
/**
 * G7: post-edit format / diagnostics failures must reach the tool result, not
 * only the Host trace log. Silent `trace(...skipped)` alone is a regression.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'agent/auto-context.mjs'), 'utf8')

assert.match(source, /post-edit format skipped/, 'format failure path still named')
assert.match(source, /post-edit diagnostics skipped/, 'diagnostics failure path still named')
assert.match(
	source,
	/\[IDE\] post-edit format skipped/,
	'format failure must surface a visible [IDE] notice on the tool result',
)
assert.match(
	source,
	/\[IDE\] post-edit diagnostics skipped/,
	'diagnostics failure must surface a visible [IDE] notice on the tool result',
)
assert.match(source, /appendToolNotice|content:\s*\[\.\.\.base,\s*\{\s*type:\s*'text'/, 'notice must append a text content part')
// Pure-trace-only catch (notice never built) is banned for these two skips.
assert.doesNotMatch(
	source,
	/catch \(error\) \{\s*trace\(`post-edit format skipped:[^`]+`\)\s*\}/,
	'format catch must not be trace-only',
)
assert.doesNotMatch(
	source,
	/catch \(error\) \{\s*trace\(`post-edit diagnostics skipped:[^`]+`\)\s*return decision\s*\}/,
	'diagnostics catch must not be trace-only',
)

console.log('OK auto-context G7: format/diagnostics skips visible on tool results')
