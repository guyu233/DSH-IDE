/**
 * Verify ModuleLoader libs carry IDE shell chrome + settings host (sources own
 * DSH_IDE_SHELL_CHROME / DSH_IDE_SETTINGS_HOST). No rewrite — bake via rebuild.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function assertContains(file, needles) {
	const path = join(repoRoot, file)
	const text = readFileSync(path, 'utf8')
	for (const needle of needles) {
		if (!text.includes(needle)) {
			console.error(`missing ${JSON.stringify(needle)} in ${file}; rebuild client lib from overlaid source`)
			process.exit(1)
		}
	}
	console.log(`ok → ${file}`)
}

assertContains('dsh/client/ui-settings-general/lib/client.js', [
	'__DSH_IDE_SETTINGS_HOST__',
	'IdeSettingsPortal',
	'__DSH_IDE_CANVAS__!=null',
	'DSH_OPEN_SETTINGS_EDITOR_EVENT',
	// 0.3 minify: portal wraps the already-built panel node
	'IdeSettingsPortal,{children:panel}',
])

assertContains('dsh/client/ui-sidebar/lib/client.js', [
	'__DSH_IDE_CANVAS__!=null',
	// 0.3 minify: canvas gate before the Desktop sidebar toggle Tooltip
	'__DSH_IDE_CANVAS__!=null?null:(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tooltip',
	'darwinDesktop&&toggle!==null&&(0,react_jsx_runtime.jsx)(`div`,{className:SidebarRoot_module_css_default.topStrip',
])
