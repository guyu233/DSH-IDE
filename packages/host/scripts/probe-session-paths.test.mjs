#!/usr/bin/env node
/**
 * Plugin SESSION_PATHS must match IDE dshProtocol DSH_SESSION / DSH_SESSION_ROOT.
 * Product control surface only — no retired reverse-proxy paths.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SESSION_PATHS, SESSION_ROOT } from '../src/adapters/dsh-channel/paths.ts'

const { repoRoot: root } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const protocol = readFileSync(join(root, 'packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts'), 'utf8')
const pathsMod = readFileSync(join(root, 'packages/host/src/adapters/dsh-channel/paths.ts'), 'utf8')

assert.equal(SESSION_ROOT, '/dsh-ide')
assert.match(protocol, /export const DSH_SESSION_ROOT = '\/dsh-ide'/)
assert.doesNotMatch(pathsMod, /export const DOOR_PATHS|export const DOOR_ROOT|isDoorPath/)
assert.doesNotMatch(protocol, /export const DSH_DOOR(_ROOT)?\s*=/)

const retired = ['asset', 'api', 'web', 'ws']
for (const key of retired) {
	assert.equal(SESSION_PATHS[key], undefined, `retired path ${key} must not be product`)
	assert.doesNotMatch(protocol, new RegExp(`${key}:\\s*\`\\$\\{DSH_SESSION_ROOT\\}`), `IDE must not keep DSH_SESSION.${key}`)
}

for (const [key, path] of Object.entries(SESSION_PATHS)) {
	assert.ok(path.startsWith(`${SESSION_ROOT}/`), `${key} under SESSION_ROOT`)
	const suffix = path.slice(SESSION_ROOT.length)
	assert.match(
		protocol,
		new RegExp(`${key}:\\s*\`\\$\\{DSH_SESSION_ROOT\\}${suffix.replace(/\//g, '\\/')}\``),
		`IDE DSH_SESSION.${key} → ${path}`,
	)
}

console.log(`OK session paths sync (${Object.keys(SESSION_PATHS).length} control routes)`)
