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
 *   node scripts/apply-ide-client-overlays.mjs --source-only   # skip ModuleLoader lib patchers (pre-rebuild)
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourceOnly = process.argv.includes('--source-only')
/**
 * R-14 commit A is a pure upstream tree: no IDE markers exist, so every
 * assertion in this file is expected to fail there. `--upstream` (or the env
 * marker the build sets when the overlay registry is absent) turns the whole
 * verifier into a no-op instead of a false red.
 */
const upstreamMode = process.argv.includes('--upstream') || process.env.DSH_IDE_TREE_MODE === 'upstream'
if (upstreamMode) {
	console.log('skip IDE client overlay verification (pure upstream tree)')
	process.exit(0)
}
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

/**
 * `--source-only` runs BEFORE the rebuild, when `lib/` is by definition the
 * previous build's output. In the R-14 commit-A tree that output is upstream-only,
 * so these markers are legitimately absent; failing here would reject the exact
 * state the rebuild is about to replace. The same check runs again after the copy
 * (without --source-only), which is where it belongs.
 */
if (!sourceOnly) {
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
			console.log(`lib overlay present -> ${libPath}`)
			continue
		}
		console.error(`connection lib followBrowserNetwork overlay missing -> ${libPath}`)
		process.exit(1)
	}
}

// --- Single-workspace identity (ui-workspace) ---
const SW_MARKER = 'DSH_IDE_SINGLE_WORKSPACE'
const workspaceBrowserSrc = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'src', 'client', 'rows', 'WorkspaceBrowser.tsx')
const workspaceBrowserLib = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'lib', 'types', 'client', 'rows', 'WorkspaceBrowser.js')
const shortcutsSrc = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'src', 'client', 'shortcuts.ts')
const shortcutsLib = join(repoRoot, 'dsh', 'client', 'ui-workspace', 'lib', 'types', 'client', 'shortcuts.js')

for (const path of [workspaceBrowserSrc, workspaceBrowserLib, shortcutsSrc, shortcutsLib]) {
	const isLib = path.includes(`${join('lib', 'types')}`) || path.includes('/lib/') || path.includes('\\lib\\')
	// --source-only runs before the rebuild: lib/ still holds the previous build
	// (upstream-only in the R-14 commit-A tree), so its marker is legitimately absent.
	if (sourceOnly && isLib) continue
	if (!existsSync(path)) {
		// Pre-build: src must exist; lib/ is produced by build-dsh-client and re-checked after copy.
		if (isLib) {
			console.log(`skip missing lib (pre-build) -> ${path}`)
			continue
		}
		console.error(`missing ${path}`)
		process.exit(1)
	}
	const text = readFileSync(path, 'utf8')
	if (!text.includes(SW_MARKER)) {
		console.error(`single-workspace overlay missing in ${path}; re-apply after sync or restore the DSH_IDE_SINGLE_WORKSPACE patch`)
		process.exit(1)
	}
	console.log(`single-workspace overlay present -> ${path}`)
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
		const isLib = path.includes(`${join('lib', 'types')}`) || path.includes('/lib/') || path.includes('\\lib\\')
		if (sourceOnly && isLib) continue
		if (!existsSync(path)) {
			if (isLib) {
				console.log(`skip missing lib (pre-build) -> ${path}`)
				continue
			}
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
		console.log(`shell chrome overlay present -> ${path}`)
	}
	const shellLibsPresent = shellSrc.every((path) => !path.includes(`${join('lib', 'types')}`) || existsSync(path))
		&& shellSrc.filter((path) => path.includes(`${join('lib', 'types')}`)).every(existsSync)
	if (sourceOnly) {
		console.log('skip lib patchers (--source-only; ModuleLoader libs verified after rebuild)')
	} else if (!shellLibsPresent) {
		console.log('skip lib patchers (pre-build; libs not copied yet)')
	} else {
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

// --- Fork feature strings in shipped libs (R-14 acceptance, ledger D-04) ---
// The failure this catches was invisible for weeks: src carried the IDE fork,
// lib/ did not, and the IDE ran upstream code. Checking the compiled surface for
// a string only the fork contains is the cheapest proof that the change shipped.
if (!sourceOnly) {
	const FORK_FEATURES = [
		['ui-chat', 'lib/client.js', ['getFloatingPortalRoot'], 'StatsPills / TurnUsagePanel floating portal'],
		['ui-dockkit', 'lib/client.js', ['hideStrip', 'getFloatingPortalRoot'], 'hideStrip dock chrome'],
		['ui-primitives', 'lib/client.js', ['dsh-ide:command-ack', 'runIdeCommandAwaitAck', 'getFloatingPortalRoot'], 'IDE-DEF-33 command ack'],
		['ui-renderer', 'lib/types/client/document-portal.js', ['getFloatingPortalRoot'], 'IDE-DEF-06 theme portal'],
	]
	for (const [pkg, rel, needles, label] of FORK_FEATURES) {
		const path = join(repoRoot, 'dsh', 'client', pkg, rel)
		if (!existsSync(path)) {
			console.log(`skip fork feature check (lib not built yet) → ${pkg}/${rel}`)
			continue
		}
		const text = readFileSync(path, 'utf8')
		const missing = needles.filter((needle) => !text.includes(needle))
		if (missing.length > 0) {
			console.error(
				`fork feature missing from shipped lib: ${pkg}/${rel} — ${label}; ` +
				`expected ${missing.map((n) => JSON.stringify(n)).join(', ')}. Rebuild: node scripts/build-dsh-client.mjs --only ${pkg}`,
			)
			process.exit(1)
		}
		console.log(`fork feature present → ${pkg}/${rel} (${label})`)
	}
}

// --- Repair `{}.DSH_CLIENT_*` in shipped ModuleLoader libs ---
{
	const brandLib = join(repoRoot, 'dsh', 'client', 'ui-brand-official', 'lib', 'client.js')
	if (sourceOnly) {
		console.log('skip env-defines verify (--source-only)')
	} else if (!existsSync(brandLib)) {
		console.log('skip env-defines verify (pre-build; brand lib not copied yet)')
	} else {
		const patcher = join(repoRoot, 'scripts', 'patch-client-env-defines.mjs')
		const result = spawnSync(process.execPath, [patcher], { cwd: repoRoot, stdio: 'inherit' })
		if (result.status !== 0) {
			process.exit(result.status ?? 1)
		}
	}
}
