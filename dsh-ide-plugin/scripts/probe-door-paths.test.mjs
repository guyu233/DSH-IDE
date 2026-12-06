#!/usr/bin/env node
/**
 * Plugin DOOR_PATHS must match IDE dshProtocol DSH_DOOR / DSH_DOOR_ROOT.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOOR_PATHS, DOOR_ROOT } from '../host/paths.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const protocol = readFileSync(join(root, 'src/vs/platform/dsh/common/dshProtocol.ts'), 'utf8')

assert.equal(DOOR_ROOT, '/dsh-ide')
assert.match(protocol, /export const DSH_DOOR_ROOT = '\/dsh-ide'/)

for (const [key, path] of Object.entries(DOOR_PATHS)) {
	assert.ok(path.startsWith(`${DOOR_ROOT}/`), `${key} under DOOR_ROOT`)
	const suffix = path.slice(DOOR_ROOT.length) // e.g. /hello or /ide/inbox
	assert.match(
		protocol,
		new RegExp(`${key}:\\s*\`\\$\\{DSH_DOOR_ROOT\\}${suffix.replace(/\//g, '\\/')}\``),
		`IDE DSH_DOOR.${key} → ${path}`,
	)
}

console.log(`OK door paths sync (${Object.keys(DOOR_PATHS).length} routes)`)
