#!/usr/bin/env node
/**
 * G7 + IDE-DEF-34 coexistence:
 * Post-edit format/diagnostics still run (fire-and-forget), and skip paths
 * remain named in the trace. Same-turn tool-result notices were removed so
 * Desktop/shared Agent turns never await the IDE inbox (Cursor Agents ⊥ IDE).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'src/adapters/dsh-channel/auto-context.ts'), 'utf8')

assert.match(source, /post-edit format skipped/, 'format failure path still named')
assert.match(source, /post-edit diagnostics skipped/, 'diagnostics failure path still named')
assert.match(source, /void hostSafePromise\('L4\/post-edit'/, 'post-edit must be non-blocking (coexistence)')
assert.match(
	source,
	/Same-turn tool-result notices are best-effort only|fire-and-forget|non-blocking/,
	'coexistence tradeoff must be documented in auto-context',
)

console.log('OK auto-context G7/DEF-34: post-edit non-blocking; skip paths still traced')
