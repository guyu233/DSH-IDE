#!/usr/bin/env node
/**
 * Offline launch-hygiene gate for EditorPeer / source-tree IDE.
 * Asserts VSCODE_DEV scrub, no fake product.commit, nativeBuild target,
 * critical natives / ui-layout shell / vscode-file worker allow (no launch-time fixOut).
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ideLaunchEnv } from '../src/adapters/runtime/scrub-env.ts'

const scriptsDir = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(scriptsDir, '..')
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

// --- scrub / VSCODE_DEV (checkout) ---
const env = ideLaunchEnv(() => ({
	PATH: '/usr/bin',
	VSCODE_IPC_HOOK: '\\\\.\\pipe\\parent',
	VSCODE_ESM_ENTRYPOINT: 'vs/workbench/api/node/extensionHostProcess',
	CHROME_CRASHPAD_PIPE_NAME: '\\\\.\\pipe\\crashpad',
}), 1, {})
assert.equal(env.VSCODE_DEV, '1', 'Launch must stamp VSCODE_DEV=1 for checkout out/')
assert.equal(env.ELECTRON_RUN_AS_NODE, undefined)
assert.equal(env.VSCODE_IPC_HOOK, undefined, 'parent VSCODE_IPC_HOOK must not reach IDE')
assert.equal(env.VSCODE_ESM_ENTRYPOINT, undefined, 'parent VSCODE_ESM_ENTRYPOINT must not reach IDE')
assert.equal(env.CHROME_CRASHPAD_PIPE_NAME, undefined)
const packagedEnv = ideLaunchEnv(() => ({ PATH: '/usr/bin' }), 1, {}, { packaged: true })
assert.equal(packagedEnv.VSCODE_DEV, undefined, 'slim plugin/app must not stamp VSCODE_DEV')

// --- product.json must not pretend to be packaged ---
const product = JSON.parse(readFileSync(join(repoRoot, 'packages', 'workbench', 'product.json'), 'utf8'))
assert.equal(product.commit, undefined, 'product.commit must be unset in source tree (asar AMD path)')

// --- nativeBuild tracks borrowed Desktop Electron major ---
const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
assert.equal(pkg.nativeBuild?.runtime, 'electron')
assert.ok(pkg.nativeBuild?.target, 'nativeBuild.target required')
assert.match(String(pkg.nativeBuild.target), /^\d+\.\d+\.\d+/, 'nativeBuild.target semver')
{
	const major = Number(String(pkg.nativeBuild.target).split('.')[0])
	assert.equal(major, 44, 'nativeBuild.target major must match borrowed Desktop Electron (44.x)')
}
assert.ok(pkg.dependencies?.['@vscode/sqlite3'], '@vscode/sqlite3 must be a root dependency')

// --- ui-layout product entry (R-16: the only root registrar) ---
assert.ok(
	existsSync(join(repoRoot, 'dsh', 'client', 'ui-layout', 'lib', 'client.js')),
	'ui-layout lib/client.js missing — run node scripts/build-dsh-client.mjs',
)

// --- side-by-side width contract (docs â?code) ---
const layoutSrc = readFileSync(
	join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshShell', 'common', 'dshSidebarLayout.ts'),
	'utf8',
)
// WB-Q4/Q13: single source for the host-box floors; inner columns belong to ui-layout AppFrame.
assert.match(layoutSrc, /export const DSH_CHAT_MIN_WIDTH\s*=\s*360/)
assert.match(layoutSrc, /export const DSH_CHAT_MIN_HEIGHT\s*=\s*120/)
assert.ok(!/resolveDshSidebarLayout|computeDshSideBySideSidebarWidth/.test(layoutSrc),
	'no second in-pane split / one-shot widen policy: the embedded AppFrame grid owns inner columns')


// --- frameless worker vscode-file allow (Electron 44+) ---
const appSrc = readFileSync(
	join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'code', 'electron-main', 'app.ts'),
	'utf8',
)
assert.match(
	appSrc,
	/!\s*frame\s*\|\|\s*frame\.isDestroyed\(\)\s*\)\s*&&\s*windows\.length\s*>\s*0/,
	'app.ts must allow frameless vscode-file worker loads',
)

// --- surface must not Ready+empty after bootFailed ---
const surfaceSrc = readFileSync(
	join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshSurface', 'electron-browser', 'dshSurfaceService.ts'),
	'utf8',
)
assert.match(surfaceSrc, /settleBootOutcome/)
assert.match(surfaceSrc, /decideDshSurfaceBootOutcome|hasDshProductChromeBlocks/)
assert.match(surfaceSrc, /bootFailed/)

const bootOutcomeSrc = readFileSync(
	join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshSurface', 'common', 'dshSurfaceBootOutcome.ts'),
	'utf8',
)
assert.match(bootOutcomeSrc, /decideDshSurfaceBootOutcome/)
assert.match(bootOutcomeSrc, /hasDshProductChromeBlocks/)

// --- deviceid: native addon or registry fallback must exist ---
{
	const idSrc = readFileSync(join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'base', 'node', 'id.ts'), 'utf8')
	assert.match(idSrc, /getWindowsDevDeviceIdFromRegistry/, 'id.ts must fall back to DeveloperTools registry')
	assert.match(idSrc, /SOFTWARE\\\\Microsoft\\\\DeveloperTools/, 'registry path must match @vscode/deviceid')
	const accountClient = readFileSync(
		join(repoRoot, 'dsh', 'client', 'ui-settings-account', 'lib', 'client.js'),
		'utf8',
	)
	assert.ok(!accountClient.includes('{}.DSH_CLIENT_VERSION'), 'account client must not carry broken {}.DSH_CLIENT_VERSION')
	// 0.3 minify may emit double-quoted or backtick string literals.
	assert.match(accountClient, /accountClientMetadata\(locale,(?:"[^"]+"|`[^`]+`)\)/, 'account client must inline DSH_CLIENT_VERSION')
	const brandClient = readFileSync(
		join(repoRoot, 'dsh', 'client', 'ui-brand-official', 'lib', 'client.js'),
		'utf8',
	)
	assert.ok(!/"local"\s*!==\s*[`'"]official[`'"]/.test(brandClient), 'brand gate must not early-return on local profile')
	assert.match(brandClient, /sidebar\.brand\.mark/, 'official brand must inject sidebar.brand.mark')
	assert.match(brandClient, /OfficialBrandName/, 'official brand wordmark must be present')
}

console.log('OK launch hygiene: VSCODE_DEV, no product.commit, natives contract, ui-layout shell, 660, worker allow, settleBootOutcome, deviceid/account env')
