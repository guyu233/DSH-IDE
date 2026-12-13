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
	// 0.3 minify of `if (embedded) { return dialog }`
	['embedded-panel', 'if(embedded)return dialog'],
	['css-map', '"embedded":'],
	// hashed class name varies; keep the embedded token in the stylesheet text
	['embedded-css', '_embedded{'],
	['embedded-prop', 'embedded:ideShell'],
	// General section row separators (IDE-readable surface)
	['general-divider', '--dsw-alias-border-l2'],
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
