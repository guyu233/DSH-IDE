#!/usr/bin/env node
/**
 * γ runtime: CLI handoff, stamp gate, no hot-path papers.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const launch = readFileSync(join(root, 'src/adapters/runtime/launch.ts'), 'utf8')
const controller = readFileSync(join(root, 'src/kernel/lifecycle/controller.ts'), 'utf8')
const fsBorrow = readFileSync(join(root, 'src/adapters/runtime/borrow/fs.ts'), 'utf8')
const scrub = readFileSync(join(root, 'src/adapters/runtime/scrub-env.ts'), 'utf8')
const materialize = readFileSync(join(root, 'src/adapters/runtime/borrow/materialize.ts'), 'utf8')

assert.equal(existsSync(join(root, 'launch/fix-out.mjs')), false)
assert.equal(existsSync(join(root, 'launch/focus-window.mjs')), false)
assert.equal(existsSync(join(root, 'launch/open-path.mjs')), false)
assert.ok(existsSync(join(root, 'src/adapters/runtime/install-prepare.ts')))

assert.match(launch, /resolveLiveIdePid/)
assert.match(launch, /readCodeLockPid/)
assert.match(launch, /ELECTRON_RUN_AS_NODE/)
assert.doesNotMatch(launch, /materializeBorrow|skipMaterialize|ensureElectronRuntime|ensureVSCodeApp/)
assert.match(launch, /waitForCodeLockPid/, 'cold start must wait for code.lock contract')
assert.match(launch, /spawnWindowsIde/, 'Windows must use the spawn-windows helper (direct child_process.spawn, Q1)')
{
	const spawnWindows = readFileSync(join(root, 'src/adapters/runtime/spawn-windows.ts'), 'utf8')
	assert.match(spawnWindows, /child_process\.spawn|from 'node:child_process'/, 'Windows spawn is direct child_process.spawn (Q1)')
	assert.doesNotMatch(spawnWindows, /Start-Process/, 'the PowerShell Start-Process shell is gone (Q1 定直接 spawn)')
	assert.doesNotMatch(spawnWindows, /Invoke-CimMethod[\s\S]*Win32_Process/, 'must not Create via WMI (drops Process env)')
}
assert.match(launch, /startIdeProcess/, 'all kinds share one start helper')
assert.match(launch, /launchWindowsGui kind=\$\{kind\}/, 'Windows GUI Create covers cold|focus|open-folder')
assert.doesNotMatch(launch, /DEFAULT_LAUNCH_WATCH_MS|focusPid\s*:|STDOUT_LOG|cdpPort = 9229/)
assert.doesNotMatch(launch, /\bpreferPid\b|\bsoftAdopt\b/, 'must not soft-adopt helper pid as primary')
assert.match(launch, /Do not treat the Create \/ helper pid|Do not treat the helper/)
assert.match(launch, /code\.lock missing/)
assert.match(launch, /requires a valid ready stamp/)
assert.ok(existsSync(join(root, 'src/adapters/runtime/spawn-windows.ts')))
// focus/open-folder must not keep a Windows-only CLI nest-spawn branch
assert.doesNotMatch(
	launch,
	/kind === 'focus'[\s\S]*ELECTRON_RUN_AS_NODE = '1'[\s\S]*spawnDetached/,
	'Windows second-instance must not nest-spawn CLI; use startIdeProcess',
)

assert.doesNotMatch(controller, /ideFolders|rememberIdeFolders|startInFlight|setTimeout|1500/)
assert.match(controller, /onPeerReady/)
assert.match(controller, /assertReadyStamp/)
assert.match(controller, /\binstall\b/)
assert.match(controller, /if \(installInFlight\)/)
assert.match(controller, /stamp:\s*ready\.stamp/)
assert.match(controller, /--dsh-open-settings/, 'openSettings must reach the IDE argv')
assert.match(controller, /!openSettings && !newWindow && isEnsureOnlyFocus/, 'openSettings and --new-window must not take the no-spawn ensure-only shortcut')

assert.doesNotMatch(scrub, /localScrubbedParentEnv/)
assert.match(scrub, /dsh-subprocess.*scrubbedParentEnv|scrubbedParentEnv missing/)

// γ must not *silently* copy: a copy is allowed only as the explicit
// cross-volume fallback (typed `CrossDeviceLinkError` → `action: 'copy'`),
// never as a blanket degradation of a same-volume hardlink.
assert.doesNotMatch(fsBorrow, /cpSync\(target/)
assert.match(fsBorrow, /instanceof CrossDeviceLinkError/, 'the copy fallback must be gated on the typed EXDEV error')
assert.match(fsBorrow, /return 'copy'/, 'the cross-volume fallback must report itself as a copy')
assert.match(fsBorrow, /hardlink failed|junction failed/)

assert.doesNotMatch(materialize, /pathExistsOrAsarVirtual|asar virtual/i)

console.log('OK γ launch reuse: stamp-only CLI + no L2 papers')
