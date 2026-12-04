#!/usr/bin/env node
/**
 * Keep client.js DICT in sync with package locale JSON.
 *
 * catalog = locale/*.json (Host plugin catalog / meta)
 * runtime = client.js DICT (ModuleLoader browser half cannot require package JSON)
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const en = JSON.parse(readFileSync(join(root, 'locale/en.json'), 'utf8'))
const zh = JSON.parse(readFileSync(join(root, 'locale/zh.json'), 'utf8'))
const client = readFileSync(join(root, 'client.js'), 'utf8')

function assertDictValue(lang, key, expected) {
	assert.ok(
		client.includes(`'${expected}'`) || client.includes(`"${expected}"`) || client.includes(JSON.stringify(expected)),
		`client.js ${lang} DICT value drift for ${key}`,
	)
}

const keys = Object.keys(en).filter((key) => key !== 'meta')
assert.deepEqual(
	Object.keys(zh).filter((key) => key !== 'meta').sort(),
	[...keys].sort(),
	'en.json and zh.json must share the same runtime keys',
)

for (const key of keys) {
	assert.equal(typeof zh[key], 'string', `zh.json missing ${key}`)
	assert.match(client, new RegExp(`${key}:\\s*['"]`), `client.js DICT missing key ${key}`)
	assertDictValue('en', key, en[key])
	assertDictValue('zh', key, zh[key])
}

assert.match(client, /APP_ID\s*=\s*['"]dsh-ide['"]/)
assert.match(client, /LAUNCH_ROUTE\s*=\s*['"]\/dsh-ide\/launch['"]/)
assert.match(client, /const DICT = \{/, 'runtime strings live in client.js DICT (not require of locale JSON)')
console.log(`OK locale sync (${keys.length} keys × en/zh) + launch constants`)
