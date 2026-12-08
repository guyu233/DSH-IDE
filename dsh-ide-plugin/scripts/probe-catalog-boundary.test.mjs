#!/usr/bin/env node
/**
 * L1 Catalog boundary: product entry only — no launch/borrow/peer/agent imports.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const catalogRoot = join(root, 'catalog')

function walk(dir) {
	const out = []
	for (const name of readdirSync(dir)) {
		const abs = join(dir, name)
		if (statSync(abs).isDirectory()) out.push(...walk(abs))
		else out.push(abs)
	}
	return out
}

const files = walk(catalogRoot).filter((p) => /\.(js|mjs|json)$/.test(p))
assert.ok(files.some((p) => p.endsWith('client.js')), 'catalog/client.js required')
assert.ok(files.some((p) => p.endsWith('locale\\en.json') || p.endsWith('locale/en.json')), 'catalog/locale/en.json required')
assert.ok(files.some((p) => p.endsWith('locale\\zh.json') || p.endsWith('locale/zh.json')), 'catalog/locale/zh.json required')

const client = readFileSync(join(catalogRoot, 'client.js'), 'utf8')
assert.match(client, /window\.__ModuleLoader__\.load\s*\(\s*\{\s*id:\s*['"]dsh-ide['"]/)
assert.match(client, /window\.__DSH_IDE__\s*=/)
assert.match(client, /LAUNCH_ROUTE\s*=\s*['"]\/dsh-ide\/launch['"]/)
assert.match(client, /credentials:\s*['"]same-origin['"]/)
assert.match(client, /COMPOSER_SELECTOR\s*=\s*['"]\[data-composer-input\]\[contenteditable="true"\]['"]/)
assert.doesNotMatch(client, /conversation\.composer\.bar.*data-composer-input.*role="textbox"/)
assert.doesNotMatch(client, /createIdeToolsEntry|data-dsh-ide-tools|createEditorEntry|data-dsh-ide-entry|conversation\.session\.header\.utilities/)
assert.match(client, /\['session',\s*'sessionHeader'\]/)

const forbidden = [
	/from\s+['"]\.\.\/launch\//,
	/from\s+['"]\.\.\/peer\//,
	/from\s+['"]\.\.\/agent\//,
	/from\s+['"]\.\.\/shared\//,
	/createTicket|writeEndpoint|materializeBorrow|registerIdeTools|createInbox/,
	/Authorization:\s*['"]DshIde/,
	/Authorization:\s*['"]DshEditor/,
]
for (const pattern of forbidden) {
	assert.doesNotMatch(client, pattern, `L1 catalog must not cross into other layers: ${pattern}`)
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.equal(pkg.exports?.['./client'], './catalog/client.js')
assert.equal(pkg.exports?.['./locale/*.json'], './catalog/locale/*.json')

console.log('OK catalog L1 boundary + package exports')
