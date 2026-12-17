/**
 * Verify IDE-owned markers in dsh/client sources + shipped ModuleLoader libs.
 *
 * R-15: **nothing here rewrites bytes.** Every mark below is authored in the
 * overlay source under `dsh/ide-overlays/client/<pkg>/...` and reaches the
 * shipped `lib/` only through `scripts/build-dsh-client.mjs` (tsc/tsdown). The
 * former `_patch-*-libs.mjs` / `patch-client-env-defines.mjs` scripts were
 * string-surgery on emitted JS; upstream minification changes silently broke
 * them, and the IDE ran code no source produced (ledger D-05). They are gone.
 * This file only asserts, so a failing needle means "rebuild", never "patch".
 *
 * Marker → owning source file:
 *   DSH_IDE_ORIGIN_FOLLOW_BROWSER_NETWORK  connection/src/client/index.ts
 *   DSH_IDE_CONNECTION_PUBLISH            connection/src/client/index.ts
 *   DSH_IDE_SINGLE_WORKSPACE              ui-workspace/src/client/{rows/WorkspaceBrowser.tsx,shortcuts.ts}
 *   DSH_IDE_SHELL_CHROME                  ui-sidebar/src/client/SidebarRoot.tsx
 *   DSH_IDE_SETTINGS_HOST                 ui-settings-general/src/client/SettingsRoot.tsx
 *   DSH_CLIENT_* (official profile)       build-dsh-client.mjs → client tsdown env
 *
 * Usage:
 *   node scripts/verify-client-overlays.mjs                  # after the lib copy
 *   node scripts/verify-client-overlays.mjs --source-only     # before the rebuild
 *   node scripts/verify-client-overlays.mjs --upstream        # pure-upstream tree (R-14 A)
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourceOnly = process.argv.includes('--source-only')
const upstreamMode = process.argv.includes('--upstream') || process.env.DSH_IDE_TREE_MODE === 'upstream'

if (upstreamMode) {
	console.log('skip IDE client overlay verification (pure upstream tree)')
	process.exit(0)
}

const clientRoot = join(repoRoot, 'dsh', 'client')
const failures = []
function fail(message) {
	failures.push(message)
	console.error(message)
}
function read(rel) {
	const p = join(clientRoot, rel)
	return existsSync(p) ? readFileSync(p, 'utf8') : null
}
function requireMarker(rel, needle, label) {
	const text = read(rel)
	if (text === null) { fail(`missing ${rel} (${label})`); return }
	if (!text.includes(needle)) { fail(`missing ${label} ${JSON.stringify(needle)} in ${rel}`); return }
	console.log(`ok ${label} -> ${rel}`)
}

// ── 1. Source-side markers: the overlay authors these, not a patcher. ─────────
requireMarker('connection/src/client/index.ts', 'DSH_IDE_ORIGIN_FOLLOW_BROWSER_NETWORK', 'origin-follow-browser-network')
requireMarker('connection/src/client/index.ts', 'DSH_IDE_CONNECTION_PUBLISH', 'connection-publish')
requireMarker('ui-workspace/src/client/rows/WorkspaceBrowser.tsx', 'DSH_IDE_SINGLE_WORKSPACE', 'single-workspace(browser)')
requireMarker('ui-workspace/src/client/shortcuts.ts', 'DSH_IDE_SINGLE_WORKSPACE', 'single-workspace(shortcuts)')
requireMarker('ui-sidebar/src/client/SidebarRoot.tsx', 'DSH_IDE_SHELL_CHROME', 'shell-chrome')
requireMarker('ui-settings-general/src/client/SettingsRoot.tsx', 'DSH_IDE_SETTINGS_HOST', 'settings-host')

// `--source-only` runs before the rebuild: `lib/` still holds the previous
// build's output (upstream-only in the R-14 commit-A tree), so every lib needle
// below is legitimately absent. The same assertions run again after the copy.
if (sourceOnly) {
	console.log('skip lib assertions (--source-only; ModuleLoader libs verified after rebuild)')
	report()
}

// ── 2. Shipped libs must carry what the source says they carry. ──────────
// Each row: [package, path under the package, needles, label]. A miss means the
// lib predates its source — rebuild, never hand-edit (D-05).
const LIB_MARKERS = [
	['connection', 'lib/types/client/index.js', ['__DSH_CONNECTION__'], 'connection publish (types)'],
	['connection', 'lib/client.node.js', ['__DSH_CONNECTION__'], 'connection publish (node)'],
	['connection', 'lib/client.browser.js', ['__DSH_CONNECTION__'], 'connection publish (browser)'],
	['connection', 'lib/types/client/index.js', ['followBrowserNetwork:!1', 'followBrowserNetwork: false', 'followBrowserNetwork:false'], 'origin follow=false (types)'],
	['connection', 'lib/client.node.js', ['followBrowserNetwork:!1', 'followBrowserNetwork: false', 'followBrowserNetwork:false'], 'origin follow=false (node)'],
	['connection', 'lib/client.browser.js', ['followBrowserNetwork:!1', 'followBrowserNetwork: false', 'followBrowserNetwork:false'], 'origin follow=false (browser)'],
	['ui-workspace', 'lib/types/client/rows/WorkspaceBrowser.js', ['DSH_IDE_SINGLE_WORKSPACE'], 'single-workspace(browser)'],
	['ui-workspace', 'lib/types/client/shortcuts.js', ['DSH_IDE_SINGLE_WORKSPACE'], 'single-workspace(shortcuts)'],
	['ui-sidebar', 'lib/types/client/SidebarRoot.js', ['DSH_IDE_SHELL_CHROME'], 'shell-chrome'],
	['ui-settings-general', 'lib/types/client/SettingsRoot.js', ['DSH_IDE_SETTINGS_HOST'], 'settings-host'],
]

// Fork feature strings: compiled-surface proof that a registered fork shipped
// (the failure D-04 caught: src forked, lib not rebuilt).
const FORK_FEATURES = [
	['ui-chat', 'lib/client.js', ['getFloatingPortalRoot'], 'StatsPills / TurnUsagePanel floating portal'],
	['ui-dockkit', 'lib/client.js', ['hideStrip', 'getFloatingPortalRoot'], 'hideStrip dock chrome'],
	['ui-primitives', 'lib/client.js', ['runIdeCommandAwaitAck', 'getFloatingPortalRoot', 'dsh.ide.openFile'], 'IDE-DEF-33 command ack → W3 bridge bus (request envelope)'],
	['ui-renderer', 'lib/types/client/document-portal.js', ['getFloatingPortalRoot'], 'IDE-DEF-06 theme portal'],
]

// Settings embed (formerly `_patch-settings-embed-libs.mjs`): the embedded
// panel, its closed event, and the General-section dividers, all authored in
// `ui-settings-general/src/client/SettingsRoot.tsx` + `GeneralSection.module.css`.
const SETTINGS_EMBED = [
	['closed-event', 'DSH_SETTINGS_CLOSED_EVENT'],
	['request-close', 'dsh-ide:request-close-settings'],
	['was-open', 'wasOpen.current'],
	['embedded-panel', 'if(embedded)return dialog'],
	['css-map', '"embedded":'],
	['embedded-css', '_embedded{'],
	['embedded-prop', 'embedded:ideShell'],
	['general-divider', '--dsw-alias-border-l2'],
]

// Shell chrome (formerly `_patch-ide-shell-chrome-libs.mjs`): the settings
// portal and the canvas-gated sidebar toggle, authored in the two root
// components under `ui-settings-general` / `ui-sidebar`.
const SHELL_CHROME = [
	['ui-settings-general', 'lib/client.js', [
		'__DSH_IDE_SETTINGS_HOST__', 'IdeSettingsPortal', '__DSH_IDE_CANVAS__!=null',
		'DSH_OPEN_SETTINGS_EDITOR_EVENT', 'IdeSettingsPortal,{children:panel}',
	], 'settings portal'],
	['ui-sidebar', 'lib/client.js', [
		'__DSH_IDE_CANVAS__!=null',
		'__DSH_IDE_CANVAS__!=null?null:(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tooltip',
		'darwinDesktop&&toggle!==null&&(0,react_jsx_runtime.jsx)(`div`,{className:SidebarRoot_module_css_default.topStrip',
	], 'sidebar chrome'],
]

function assertAny(rel, needles, label) {
	const text = read(rel)
	if (text === null) { console.log(`skip ${label} (lib not built yet) -> ${rel}`); return }
	if (!needles.some((n) => text.includes(n))) {
		fail(`${label} missing from shipped lib: ${rel}; expected one of ${needles.map((n) => JSON.stringify(n)).join(', ')}. Rebuild: node scripts/build-dsh-client.mjs`)
		return
	}
	console.log(`ok ${label} -> ${rel}`)
}
function assertAll(rel, needles, label) {
	const text = read(rel)
	if (text === null) { console.log(`skip ${label} (lib not built yet) -> ${rel}`); return }
	const missing = needles.filter((n) => !text.includes(n))
	if (missing.length) {
		fail(`${label} incomplete in ${rel}: ${missing.map((n) => JSON.stringify(n)).join(', ')}. Rebuild: node scripts/build-dsh-client.mjs`)
		return
	}
	console.log(`ok ${label} -> ${rel}`)
}

for (const [pkg, rel, needles, label] of LIB_MARKERS) assertAny(`${pkg}/${rel}`, needles, label)
for (const [pkg, rel, needles, label] of FORK_FEATURES) assertAll(`${pkg}/${rel}`, needles, label)
for (const [pkg, rel, needles, label] of SHELL_CHROME) assertAll(`${pkg}/${rel}`, needles, label)
for (const [label, needle] of SETTINGS_EMBED) {
	const text = read('ui-settings-general/lib/client.js')
	if (text === null) { console.log(`skip settings-embed (lib not built yet)`); break }
	if (!text.includes(needle)) fail(`settings-embed ${label} ${JSON.stringify(needle)} missing from ui-settings-general/lib/client.js`)
	else console.log(`ok settings-embed ${label}`)
}

// ── 3. Official profile defines (formerly `patch-client-env-defines.mjs`). ───
// `{}.DSH_CLIENT_*` means the tsdown env substitution lost its input — a build
// configuration bug, fixed at the config root, never by rewriting emitted JS.
function walkClientJs(dir, acc = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules') continue
		const p = join(dir, entry.name)
		if (entry.isDirectory()) walkClientJs(p, acc)
		else if (entry.name === 'client.js' || entry.name.endsWith('.browser.js')) acc.push(p)
	}
	return acc
}
for (const file of walkClientJs(clientRoot)) {
	if (readFileSync(file, 'utf8').includes('{}.DSH_CLIENT_')) {
		fail(`residual {}.DSH_CLIENT_* -> ${file.slice(repoRoot.length + 1)}`)
	}
}
const brand = read('ui-brand-official/lib/client.js')
if (brand === null) {
	fail('missing ui-brand-official/lib/client.js')
} else {
	if (/"local"\s*!==\s*[`'"]official[`'"]/.test(brand) || brand.includes('"local"!==`official`')) {
		fail('brand gate still blocked on local profile; rebuild with DSH_BUILD_CLIENT_PROFILE=official')
	}
	if (!brand.includes('sidebar.brand.mark') || !brand.includes('OfficialBrandName')) {
		fail('official brand injectors missing from lib')
	}
}

report()

function report() {
	if (failures.length) {
		console.error(`\nverify-client-overlays: FAILED — ${failures.length} problem(s)`)
		process.exit(1)
	}
	console.log('\nverify-client-overlays: OK (0 byte-level patches; every marker originates in source)')
	process.exit(0)
}
