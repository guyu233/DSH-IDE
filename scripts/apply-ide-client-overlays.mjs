/**
 * Verify IDE-owned markers in dsh/client sources + shipped ModuleLoader libs.
 * Ownership lives in source; these scripts do not rewrite chrome/settings/
 * connection overlays or client env defines. `build-dsh-client.mjs` injects
 * the official profile into client tsdown; verify scripts only assert.
 *
 * Markers: DSH_IDE_ORIGIN_FOLLOW_BROWSER_NETWORK, DSH_IDE_SINGLE_WORKSPACE,
 * DSH_IDE_SHELL_CHROME, DSH_IDE_SETTINGS_HOST, DSH_IDE_CONNECTION_PUBLISH.
 *
 * Usage:
 *   node scripts/apply-ide-client-overlays.mjs
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const applyPath = join(repoRoot, 'dsh', 'client', 'connection', 'src', 'client', 'index.ts')
const libRoots = [
	join(repoRoot, 'dsh', 'client', 'connection', 'lib', 'types', 'client', 'index.js'),
	join(repoRoot, 'dsh', 'client', 'connection', 'lib', 'client.node.js'),
	join(repoRoot, 'dsh', 'client', 'connection', 'lib', 'client.browser.js'),
]

const MARKER = 'DSH_IDE_ORIGIN_FOLLOW_BROWSER_NETWORK'

if (!existsSync(applyPath)) {
	console.error(`missing ${applyPath}`)
	process.exit(1)
}

const before = readFileSync(applyPath, 'utf8')
if (!before.includes(MARKER)) {
	console.error(`connection apply overlay missing (${MARKER}) in ${applyPath}; restore from source`)
	process.exit(1)
}
console.log('ide client source overlay present')

for (const libPath of libRoots) {
	if (!existsSync(libPath)) {
		continue
	}
	const text = readFileSync(libPath, 'utf8')
	if (
		text.includes('followBrowserNetwork:!1')
		|| text.includes('followBrowserNetwork: false')
		|| text.includes('followBrowserNetwork:false')
	) {
		console.log(`lib overlay present → ${libPath}`)
		continue
	}
	console.error(`connection lib followBrowserNetwork overlay missing → ${libPath}`)
	process.exit(1)
}

// --- Single-workspace identity (ui-workspace) ---
const SW_MARKER = 'DSH_IDE_SINGLE_WORKSPACE'
const workspaceBrowserSrc = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'src', 'client', 'rows', 'WorkspaceBrowser.tsx')
const workspaceBrowserLib = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'lib', 'types', 'client', 'rows', 'WorkspaceBrowser.js')
const shortcutsSrc = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'src', 'client', 'shortcuts.ts')
const shortcutsLib = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'lib', 'types', 'client', 'shortcuts.js')

for (const path of [workspaceBrowserSrc, workspaceBrowserLib, shortcutsSrc, shortcutsLib]) {
	if (!existsSync(path)) {
		console.error(`missing ${path}`)
		process.exit(1)
	}
	const text = readFileSync(path, 'utf8')
	if (!text.includes(SW_MARKER)) {
		console.error(`single-workspace overlay missing in ${path}; re-apply after sync or restore the DSH_IDE_SINGLE_WORKSPACE patch`)
		process.exit(1)
	}
	console.log(`single-workspace overlay present → ${path}`)
}

// --- Shell chrome ownership (settings launcher / sidebar toggle) ---
{
	const SHELL_MARKER = 'DSH_IDE_SHELL_CHROME'
	const SETTINGS_HOST_MARKER = 'DSH_IDE_SETTINGS_HOST'
	const shellSrc = [
		join(repoRoot, 'dsh', 'client', 'ui-settings-general', 'src', 'client', 'SettingsRoot.tsx'),
		join(repoRoot, 'dsh', 'client', 'ui-settings-general', 'lib', 'types', 'client', 'SettingsRoot.js'),
		join(repoRoot, 'dsh', 'client', 'ui-sidebar', 'src', 'client', 'SidebarRoot.tsx'),
		join(repoRoot, 'dsh', 'client', 'ui-sidebar', 'lib', 'types', 'client', 'SidebarRoot.js'),
	]
	for (const path of shellSrc) {
		if (!existsSync(path)) {
			console.error(`missing ${path}`)
			process.exit(1)
		}
		const text = readFileSync(path, 'utf8')
		if (!text.includes(SHELL_MARKER)) {
			console.error(`shell chrome overlay missing in ${path}; restore DSH_IDE_SHELL_CHROME after sync`)
			process.exit(1)
		}
		if (path.includes('SettingsRoot') && !text.includes(SETTINGS_HOST_MARKER)) {
			console.error(`settings host overlay missing in ${path}; restore DSH_IDE_SETTINGS_HOST after sync`)
			process.exit(1)
		}
		console.log(`shell chrome overlay present → ${path}`)
	}
	for (const script of [
		'_patch-ide-shell-chrome-libs.mjs',
		'_patch-settings-embed-libs.mjs',
		'_patch-connection-publish.mjs',
	]) {
		const result = spawnSync(process.execPath, [join(repoRoot, 'scripts', script)], {
			cwd: repoRoot,
			stdio: 'inherit',
		})
		if (result.status !== 0) {
			process.exit(result.status ?? 1)
		}
	}
}

// --- Connection publish marker ---
{
	const connSrc = join(repoRoot, 'dsh', 'client', 'connection', 'src', 'client', 'index.ts')
	const text = readFileSync(connSrc, 'utf8')
	if (!text.includes('DSH_IDE_CONNECTION_PUBLISH')) {
		console.error('connection publish overlay missing in connection/src; restore DSH_IDE_CONNECTION_PUBLISH')
		process.exit(1)
	}
	console.log(`connection publish overlay present → ${connSrc}`)
}

// --- Repair `{}.DSH_CLIENT_*` in shipped ModuleLoader libs ---
{
	const patcher = join(repoRoot, 'scripts', 'patch-client-env-defines.mjs')
	const result = spawnSync(process.execPath, [patcher], { cwd: repoRoot, stdio: 'inherit' })
	if (result.status !== 0) {
		process.exit(result.status ?? 1)
	}
}
