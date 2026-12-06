/**
 * Verify settings-general ModuleLoader lib: embedded panel, closed event, divider.
 * Sources own these; no rewrite.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const path = join(repoRoot, 'dsh', 'client', 'ui-settings-general', 'lib', 'client.js')
const s = readFileSync(path, 'utf8')

const required = [
	['closed-event', 'DSH_SETTINGS_CLOSED_EVENT'],
	['request-close', 'dsh-ide:request-close-settings'],
	['was-open', 'wasOpen.current'],
	['embedded-panel', 'embedded?dialog'],
	['css-map', '"embedded":'],
	['embedded-css', '._dshEmb_embedded{'],
	['embedded-prop', 'embedded:ideShell'],
	['general-divider', '--dsh-settings-item-divider'],
]

let failed = false
for (const [label, needle] of required) {
	if (!s.includes(needle)) {
		console.error(`missing ${label} (${JSON.stringify(needle)}) in ui-settings-general/lib/client.js`)
		failed = true
	} else {
		console.log(`ok ${label}`)
	}
}

if (failed) {
	process.exit(1)
}
