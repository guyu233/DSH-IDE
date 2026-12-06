/**
 * Re-apply IDE-only patches onto synced dsh/client sources (and built libs).
 *
 * 1. When `__DSH_TRANSPORT__` is present (IDE Origin carrier), force
 *    `followBrowserNetwork: false` so browser offline does not pause Mux recovery.
 * 2. Single-workspace identity in ui-workspace (folders[0] sidebar scope;
 *    not a filesystem jail). Marker: DSH_IDE_SINGLE_WORKSPACE.
 * 3. Repair `{}.DSH_CLIENT_*` left by Rolldown when `process.env` was defined
 *    as `{}` before exact env defines (breaks account getProfile metadata).
 *
 * Usage:
 *   node scripts/apply-ide-client-overlays.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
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
const NEEDLE = `export function apply(ctx: Context, config: SyncedConfig<ConnectionConfig>): void {
  const globals = globalThis as ClientTransportGlobal
  const pageLocation = typeof location === 'undefined' ? undefined : location
  const transport = globals.__DSH_TRANSPORT__
  installConnection(ctx, {
    ...(transport === undefined ? {} : { transport }),
    recovery: resolveConnectionConfig(config.recovery.get()),
    ...(pageLocation === undefined ? {} : { location: pageLocation }),
  })
}`

const REPLACEMENT = `export function apply(ctx: Context, config: SyncedConfig<ConnectionConfig>): void {
  const globals = globalThis as ClientTransportGlobal
  const pageLocation = typeof location === 'undefined' ? undefined : location
  const transport = globals.__DSH_TRANSPORT__
  // ${MARKER}: IDE Origin answers on loopback; do not pause on browser offline.
  const hostRecovery = config.recovery.get()
  const recovery = resolveConnectionConfig(transport === undefined
    ? hostRecovery
    : { ...hostRecovery, followBrowserNetwork: false })
  installConnection(ctx, {
    ...(transport === undefined ? {} : { transport }),
    recovery,
    ...(pageLocation === undefined ? {} : { location: pageLocation }),
  })
}`

const LIB_NEEDLE = 'recovery:resolveConnectionConfig(config.recovery.get())'
const LIB_NEEDLE_SPACED = 'recovery: resolveConnectionConfig(config.recovery.get())'
const LIB_REPLACEMENT = 'recovery:resolveConnectionConfig(transport===void 0?config.recovery.get():{...config.recovery.get(),followBrowserNetwork:!1})'
const LIB_REPLACEMENT_SPACED = 'recovery: resolveConnectionConfig(transport === undefined ? config.recovery.get() : { ...config.recovery.get(), followBrowserNetwork: false })'

if (!existsSync(applyPath)) {
	console.error(`missing ${applyPath}`)
	process.exit(1)
}

const before = readFileSync(applyPath, 'utf8')
if (!before.includes(MARKER)) {
	if (!before.includes(NEEDLE)) {
		console.error('connection apply() shape changed; update scripts/apply-ide-client-overlays.mjs')
		process.exit(1)
	}
	writeFileSync(applyPath, before.replace(NEEDLE, REPLACEMENT))
	console.log(`applied IDE overlays → ${applyPath}`)
} else {
	console.log('ide client source overlay already applied')
}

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
		console.log(`lib overlay already applied → ${libPath}`)
		continue
	}
	let next = text
	if (next.includes(LIB_NEEDLE)) {
		next = next.replace(LIB_NEEDLE, LIB_REPLACEMENT)
	} else if (next.includes(LIB_NEEDLE_SPACED)) {
		next = next.replace(LIB_NEEDLE_SPACED, LIB_REPLACEMENT_SPACED)
	} else {
		console.error(`connection lib apply() shape changed; update overlay for ${libPath}`)
		process.exit(1)
	}
	writeFileSync(libPath, next)
	console.log(`applied IDE overlays → ${libPath}`)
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

// --- Repair `{}.DSH_CLIENT_*` in shipped ModuleLoader libs ---
{
	const patcher = join(repoRoot, 'scripts', 'patch-client-env-defines.mjs')
	const result = spawnSync(process.execPath, [patcher], { cwd: repoRoot, stdio: 'inherit' })
	if (result.status !== 0) {
		process.exit(result.status ?? 1)
	}
}
