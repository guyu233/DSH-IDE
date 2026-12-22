#!/usr/bin/env node
/**
 * DSH window-restore intent contract (offline source gate).
 *
 * Cursor parity: the startup preference is a *restore policy*, not a
 * window-launch switch. Two seams must stay in lockstep:
 *
 *   1. `--dsh-restore-windows` — launcher intent, resolved in the editor's
 *      window layer with user intent > launcher intent > stock default;
 *   2. `ide.surface.closed` — the editor reports that its surface is gone so
 *      the Host can honor `startupWindow: last` on platforms where the app
 *      outlives its last window.
 *
 * The probe is a source gate: TypeScript is not importable from a plain Node
 * probe, so it pins the wiring rather than the runtime.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: root } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const read = (path) => readFileSync(join(root, path), 'utf8')

const argvCommon = read('packages/workbench/src/vs/platform/environment/common/argv.ts')
const argvNode = read('packages/workbench/src/vs/platform/environment/node/argv.ts')
const restoreHelper = read('packages/workbench/src/vs/platform/dsh/electron-main/dshWindowRestore.ts')
const windowsMain = read('packages/workbench/src/vs/platform/windows/electron-main/windowsMainService.ts')
const mainService = read('packages/workbench/src/vs/platform/dsh/electron-main/dshMainService.ts')
const protocol = read('packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts')
const startupPolicy = read('packages/host/src/kernel/config/startup-policy.ts') + read('packages/host/src/adapters/runtime/startup-store.ts')
const controller = read('packages/host/src/kernel/lifecycle/controller.ts')
const assembly = read('packages/host/src/index.ts')

// ---- argv flag exists on both sides of the CLI contract -------------------
assert.match(argvCommon, /'dsh-restore-windows'\?:\s*string;/, 'NativeParsedArgs declares dsh-restore-windows')
assert.match(argvNode, /'dsh-restore-windows':\s*\{\s*type:\s*'string'/, 'CLI parser accepts dsh-restore-windows')

// ---- helper validates the same enum the schema publishes -----------------
for (const mode of ['preserve', 'all', 'folders', 'one', 'none']) {
	assert.match(restoreHelper, new RegExp(`'${mode}'`), `helper knows restore mode ${mode}`)
}
assert.match(restoreHelper, /Reflect\.get\(args, 'dsh-restore-windows'\)/, 'helper reads argv defensively')

// ---- precedence inside the window layer: user > launcher > stock ---------
const methodStart = windowsMain.indexOf('private getRestoreWindowsSetting()')
assert.ok(methodStart > 0, 'windowsMainService still owns the restore decision')
const methodEnd = windowsMain.indexOf('\n\tprivate ', methodStart + 1)
const body = windowsMain.slice(methodStart, methodEnd)
const userIndex = body.indexOf("configurationService.inspect<RestoreWindowsSetting>('window.restoreWindows')")
const intentIndex = body.indexOf('readDshRestoreIntent(')
const stockIndex = body.lastIndexOf("return 'all'")
assert.ok(userIndex > 0, 'an explicit user setting is inspected')
assert.ok(intentIndex > 0, 'launcher intent is consulted')
assert.ok(stockIndex > 0, 'stock default survives')
assert.ok(userIndex < intentIndex, 'user intent outranks launcher intent')
assert.ok(intentIndex < stockIndex, 'launcher intent outranks the stock default')
assert.ok(body.indexOf('wasRestarted') < userIndex, 'update-restart behavior stays first (stock)')

// ---- editor reports its surface closing ----------------------------------
assert.match(mainService, /onDidChangeWindowsCount/, 'DshMainService listens to the window count')
assert.match(mainService, /newCount !== 0/, 'only the last window closing counts as a closed surface')
assert.match(mainService, /dsh-parent-pid/, 'standalone Code-OSS never emits the signal')
assert.match(mainService, /DSH_IDE_NOTIFY_SURFACE_CLOSED/, 'the signal uses the shared kind constant')
assert.match(protocol, /DSH_IDE_NOTIFY_SURFACE_CLOSED = 'ide\.surface\.closed'/, 'kind constant lives in dshProtocol')

// ---- plugin speaks the intent and consumes the signal --------------------
assert.match(startupPolicy, /restoreModeForStartupTarget/, 'policy module maps targets to restore modes')
assert.match(controller, /--dsh-restore-windows=/, 'launcher passes the intent on startup')
assert.match(controller, /noteIdeSurfaceClosed/, 'controller records the closed surface')
assert.match(assembly, /'ide\.surface\.closed'/, 'Host assembly listens for the surface-close notify')
assert.match(assembly, /noteIdeSurfaceClosed\(\)/, 'Host routes the notify into the policy')
assert.ok(
	assembly.includes('ide.surface.closed') && protocol.includes("'ide.surface.closed'"),
	'Host and IDE share one notify kind literal',
)

console.log('OK window-restore intent: user > launcher > stock, editor surface-close notify wired end to end')
