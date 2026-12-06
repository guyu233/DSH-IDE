#!/usr/bin/env node
/**
 * Single source: catalog/locale/*.json -> rewrite catalog/client.js DICT.
 * ModuleLoader cannot require package JSON; DICT must stay inlined.
 */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const en = JSON.parse(readFileSync(join(root, 'catalog/locale/en.json'), 'utf8'))
const zh = JSON.parse(readFileSync(join(root, 'catalog/locale/zh.json'), 'utf8'))
const clientPath = join(root, 'catalog/client.js')
const client = readFileSync(clientPath, 'utf8')

const keys = Object.keys(en).filter((key) => key !== 'meta')
assert.deepEqual(
	Object.keys(zh).filter((key) => key !== 'meta').sort(),
	[...keys].sort(),
	'en/zh runtime keys must match',
)

function quote(value) {
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

function block(lang, source) {
	const lines = keys.map((key) => `    ${key}: ${quote(source[key])},`)
	return `  ${lang}: {\n${lines.join('\n')}\n  },`
}

const dict = `// Runtime strings (ModuleLoader browser half cannot require package JSON).
// Catalog/meta truth stays in catalog/locale/*.json - regenerate via scripts/sync-client-locale.mjs.
const DICT = {
${block('zh', zh)}
${block('en', en)}
};`

const dictPattern = /\/\/ Runtime strings \(ModuleLoader browser half cannot require package JSON\)\.[\s\S]*?\nconst DICT = \{[\s\S]*?\n\};/
assert.match(client, dictPattern, 'DICT block marker not found in catalog/client.js')
const next = client.replace(dictPattern, dict)
if (next === client) {
	console.log(`OK catalog/client.js DICT already synced (${keys.length} keys x en/zh)`)
} else {
	writeFileSync(clientPath, next)
	console.log(`OK synced catalog/client.js DICT from locale (${keys.length} keys x en/zh)`)
}
