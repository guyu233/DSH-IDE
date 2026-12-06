#!/usr/bin/env node
/**
 * Keep catalog/client.js DICT in sync with catalog/locale/*.json (bidirectional).
 *
 * catalog truth = catalog/locale/*.json (Host plugin catalog / meta + runtime keys)
 * runtime copy  = catalog/client.js DICT (ModuleLoader cannot require package JSON)
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const en = JSON.parse(readFileSync(join(root, 'catalog/locale/en.json'), 'utf8'))
const zh = JSON.parse(readFileSync(join(root, 'catalog/locale/zh.json'), 'utf8'))
const client = readFileSync(join(root, 'catalog/client.js'), 'utf8')

function assertDictValue(lang, key, expected) {
	assert.ok(
		client.includes(`'${expected}'`) || client.includes(`"${expected}"`) || client.includes(JSON.stringify(expected)),
		`catalog/client.js ${lang} DICT value drift for ${key}`,
	)
}

/** Pull runtime keys from the first DICT language block (zh). */
function dictKeysFromClient(source) {
	const match = source.match(/const DICT = \{\s*zh:\s\{([\s\S]*?)\n\s*\},/)
	assert.ok(match, 'DICT.zh block missing in catalog/client.js')
	const keys = []
	for (const line of match[1].split('\n')) {
		const keyMatch = line.match(/^\s*([A-Za-z][A-Za-z0-9_]*)\s*:/)
		if (keyMatch) keys.push(keyMatch[1])
	}
	return keys.sort()
}

const localeKeys = Object.keys(en).filter((key) => key !== 'meta').sort()
assert.deepEqual(
	Object.keys(zh).filter((key) => key !== 'meta').sort(),
	localeKeys,
	'en.json and zh.json must share the same runtime keys',
)

const dictKeys = dictKeysFromClient(client)
assert.deepEqual(
	dictKeys,
	localeKeys,
	'DICT keys must equal catalog/locale keys (run scripts/sync-client-locale.mjs)',
)

for (const key of localeKeys) {
	assert.equal(typeof zh[key], 'string', `zh.json missing ${key}`)
	assert.equal(typeof en[key], 'string', `en.json missing ${key}`)
	assert.match(client, new RegExp(`${key}:\\s*['"]`), `catalog/client.js DICT missing key ${key}`)
	assertDictValue('en', key, en[key])
	assertDictValue('zh', key, zh[key])
}

assert.match(client, /APP_ID\s*=\s*['"]dsh-ide['"]/)
assert.match(client, /LAUNCH_ROUTE\s*=\s*['"]\/dsh-ide\/launch['"]/)
assert.match(client, /credentials:\s*['"]same-origin['"]/, 'L1 launch must use page Peer (same-origin), never ticket')
assert.doesNotMatch(client, /DshIde\s|Authorization|createTicket|endpoint\.json|borrowManifest/, 'L1 must not hold Peer credentials')
assert.match(client, /const DICT = \{/, 'runtime strings live in catalog/client.js DICT')
console.log(`OK locale sync (${localeKeys.length} keys × en/zh) + L1 launch constants`)
