#!/usr/bin/env node
/**
 * Text-compose surface must stay a thin DOM fallback — no TEMP IDE helpers,
 * no multi-host closest ladder for the submit button.
 *
 * Product attach path is Chip/Quote (`attachSelection` / `addReferences`).
 * `__DSH_IDE__.compose` / `composeAndSubmit` remain for plain-text fallback only.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { pluginRoot: root } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const client = readFileSync(join(root, 'catalog/client.js'), 'utf8')
const compose = readFileSync(
	join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshCompose.ts'),
	'utf8',
)

assert.doesNotMatch(compose, /export async function composeIntoDsh\b/, 'dead composeIntoDsh must be gone')
assert.doesNotMatch(compose, /export async function composeAndSubmitIntoDsh\b/, 'TEMP composeAndSubmitIntoDsh must be gone')
assert.doesNotMatch(compose, /TEMP:\s*send a turn/, 'TEMP compose-and-submit comment must be gone')

assert.match(client, /composeAndSubmit\(text\)/)
assert.match(client, /button\[data-composer-submit\]:not\(\[disabled\]\)/)
assert.doesNotMatch(
	client,
	/closest\('\[[^\]]+\]'\)\s*\|\|\s*element\.closest\(/,
	'composeAndSubmit must not chain multiple closest() hosts',
)
assert.doesNotMatch(client, /getRootNode\?\.\(\)/, 'composeAndSubmit must not walk getRootNode as a third host')
assert.match(
	client,
	/closest\('\[[^\]]+compose[^\]]*\](?:,\s*\[[^\]]+\])?'\)/,
	'one compound closest scope for the submit button',
)

console.log('OK compose surface: no TEMP IDE helpers; single closest submit scope')
