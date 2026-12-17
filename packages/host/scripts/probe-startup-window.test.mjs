#!/usr/bin/env node
/**
 * Startup-window policy contract (offline, no Electron).
 *
 * The policy is the single decision point for "which surface comes up when DSH
 * starts". This probe pins:
 *  - the three product targets and the shipped default,
 *  - `last` resuming from the surface the user was in at exit (Cursor's
 *    "Last Used Windows" — NOT "the window that happened to close last"),
 *  - an unset policy keeping the IDE closed by default,
 *  - round-tripping through the state file (set/record/re-read),
 *  - the editor restore mode (`one`) for both editor targets,
 *  - unknown values never being stored or launched.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fixtures = []
function fixtureDir(prefix) {
	const dir = mkdtempSync(join(tmpdir(), prefix))
	fixtures.push(dir)
	return dir
}

const env = { ...process.env, LOCALAPPDATA: fixtureDir('dsh-ide-startup-') }

const {
	DEFAULT_STARTUP_TARGET,
	STARTUP_TARGETS,
	SURFACE_DESKTOP,
	SURFACE_IDE,
	normalizeStartupTarget,
	resolveStartupLaunch,
	restoreModeForStartupTarget,
} = await import(pathToFileURL(join(root, 'src/kernel/config/startup-policy.ts')).href)
const {
	readStartupState,
	recordLastSurface,
	setStartupTarget,
} = await import(pathToFileURL(join(root, 'src/adapters/runtime/startup-store.ts')).href)

// ---- surface -------------------------------------------------------------
assert.deepEqual(STARTUP_TARGETS, ['ide', 'desktop', 'last'], 'three product targets in UI order')
assert.equal(DEFAULT_STARTUP_TARGET, 'desktop', 'shipped behavior stays desktop-first')
assert.equal(normalizeStartupTarget('ide'), 'ide')
assert.equal(normalizeStartupTarget('nope'), null)
assert.equal(normalizeStartupTarget(undefined), null)

// ---- no policy file yet: default keeps the IDE closed ----------------------
assert.deepEqual(readStartupState(env), { target: null, lastSurface: null, path: readStartupState(env).path })
assert.equal(resolveStartupLaunch({}).source, 'default')
assert.equal(resolveStartupLaunch({}).launchIde, false, 'unset policy keeps the IDE closed')

// ---- explicit targets ----------------------------------------------------
assert.equal(resolveStartupLaunch({ target: 'ide' }).launchIde, true)
assert.equal(resolveStartupLaunch({ target: 'desktop' }).launchIde, false)
assert.equal(resolveStartupLaunch({ target: 'last', lastSurface: SURFACE_IDE }).launchIde, true, 'last used = IDE reopens it')
assert.equal(resolveStartupLaunch({ target: 'last', lastSurface: SURFACE_DESKTOP }).launchIde, false)
assert.equal(resolveStartupLaunch({ target: 'last', lastSurface: null }).launchIde, false, 'unknown record opens nothing extra')
// ---- restore intent: editor targets restore the last used window ---------
assert.equal(restoreModeForStartupTarget('ide'), 'one', 'choosing the IDE restores the last used window')
assert.equal(restoreModeForStartupTarget('last'), 'one', 'last used surface restores the last used window')
assert.equal(restoreModeForStartupTarget('desktop'), null, 'the app-only target opens no editor')
assert.equal(restoreModeForStartupTarget('bogus'), null, 'unknown targets carry no restore intent')

// ---- persistence round-trip ---------------------------------------------
const written = setStartupTarget('last', env)
assert.equal(written.ok, true)
assert.equal(written.target, 'last')
assert.equal(readStartupState(env).target, 'last')

const appRemains = recordLastSurface(SURFACE_DESKTOP, env)
assert.equal(appRemains.ok, true)
assert.equal(readStartupState(env).lastSurface, 'desktop')
assert.equal(
	resolveStartupLaunch({ ...readStartupState(env) }).launchIde,
	false,
	'closing the editor mid-session leaves the app in use (Cursor parity)',
)

const ideInUse = recordLastSurface(SURFACE_IDE, env)
assert.equal(ideInUse.ok, true)
assert.equal(readStartupState(env).lastSurface, 'ide', 'quitting with the editor open is remembered')
assert.equal(readStartupState(env).target, 'last', 'recording a surface never rewrites the target')

const state = readStartupState(env)
assert.equal(resolveStartupLaunch({ ...state }).launchIde, true, 'stored last=ide launches on next start')

// ---- v1 state file: `lastClosed` still reads as the surface --------------
const legacyState = { version: 1, target: 'last', lastClosed: 'ide', updatedAt: '2026-01-01T00:00:00.000Z' }
const legacyEnv = { ...process.env, LOCALAPPDATA: fixtureDir('dsh-ide-v1-') }
mkdirSync(join(legacyEnv.LOCALAPPDATA, 'dsh-ide'), { recursive: true })
writeFileSync(readStartupState(legacyEnv).path, `${JSON.stringify(legacyState, null, '\t')}\n`, 'utf8')
assert.equal(readStartupState(legacyEnv).lastSurface, 'ide', 'v1 lastClosed survives the rename')

// ---- fresh policy file stays unset ---------------------------------------
const freshEnv = { ...process.env, LOCALAPPDATA: fixtureDir('dsh-ide-fresh-') }
assert.equal(readStartupState(freshEnv).target, null, 'a fresh profile has no startup policy')
assert.equal(resolveStartupLaunch({ ...readStartupState(freshEnv) }).launchIde, false)

// ---- public getStartup exposes the policy decision ------------------------
{
	const controllerSrc = readFileSync(join(root, 'src/kernel/lifecycle/controller.ts'), 'utf8')
	const authoritySrc = readFileSync(join(root, 'src/kernel/config/authority.ts'), 'utf8')
	assert.match(authoritySrc, /launchIde: policy\.launchIde/)
	assert.match(controllerSrc, /getStartup\(\)/)
	assert.match(authoritySrc, /resolveStartupLaunch\(\{ \.\.\.stored \}\)/)
}

// ---- rejections and file shape ------------------------------------------
const rejected = setStartupTarget('everything', env)
assert.equal(rejected.ok, false)
assert.equal(rejected.code, 'bad-request')
assert.equal(readStartupState(env).target, 'last', 'a rejected target leaves the stored policy alone')

assert.equal(recordLastSurface('fs', env).ok, false, 'only ide|desktop are surface records')

const raw = JSON.parse(readFileSync(readStartupState(env).path, 'utf8'))
assert.equal(raw.version, 2, 'state file carries a version')
assert.deepEqual(Object.keys(raw).sort(), ['lastSurface', 'target', 'updatedAt', 'version'])

console.log('OK startup-window policy: 3 targets, last-used resolution, restore intent, single decision point')

for (const dir of fixtures.splice(0)) {
	rmSync(dir, { recursive: true, force: true })
}
