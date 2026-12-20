#!/usr/bin/env node
/**
 * W4.2 Q52 — static pin for the minimal Q52 trim (renderer service cut).
 *
 * Pins: the three workbench.desktop.main.ts renderer implementation entries are
 * Q52-CUT comments; the ROOM null owner registers the three DI tokens with
 * InstantiationType.Lazy; dsh.contribution.ts imports the owner; the null
 * update service lives in platform/dsh/common (electron-main file gone) and
 * app.ts imports it; the TS6192 os import is gone; the registerSingleton
 * mechanism files were not touched; the W3 bus files are still present.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..', '..')
const wb = join(repo, 'packages/workbench/src/vs')

function read(rel) { return readFileSync(join(wb, rel), 'utf8') }

// ---- 1) three entry lines commented as Q52-CUT; active imports gone -------
const main = read('workbench/workbench.desktop.main.ts').split(/\r?\n/)
const cut = (line) => /^\s*\/\/\s*W4\.2 Q52-CUT import /.test(line)
for (const [want, needle] of [
	[41, "import './services/update/electron-browser/updateService.js';"],
	[66, "import './services/telemetry/electron-browser/telemetryService.js';"],
	[86, "import '../platform/telemetry/electron-browser/customEndpointTelemetryService.js';"],
]) {
	assert.ok(main[want - 1] && cut(main[want - 1]), `workbench.desktop.main.ts:${want} must be a W4.2 Q52-CUT comment`)
	assert.ok(main[want - 1].includes(needle), `workbench.desktop.main.ts:${want} keeps the original line text after Q52-CUT`)
	assert.equal(main.filter(l => l.trim() === needle).length, 0, `no active import at workbench.desktop.main.ts for ${needle}`)
}
const active = main.filter(l => !l.trim().startsWith('//')).join('\n')
assert.equal(/services\/update\/electron-browser\/updateService\.js/.test(active), false, 'no active updateService entry')
assert.equal(/services\/telemetry\/electron-browser\/telemetryService\.js/.test(active), false, 'no active telemetryService entry')
assert.equal(/platform\/telemetry\/electron-browser\/customEndpointTelemetryService\.js/.test(active), false, 'no active customEndpoint entry')

// ---- 2) ROOM null owner: three Lazy registerSingleton ---------------------
const ownerPath = 'workbench/contrib/dsh/browser/stubs/dshNullProductServices.contribution.ts'
const owner = read(ownerPath)
assert.ok(existsSync(join(wb, ownerPath)), 'null product services contribution exists (ROOM contrib/dsh/browser/stubs)')
for (const [id, impl] of [
	['IUpdateService', 'DshNullUpdateService'],
	['ITelemetryService', 'NullTelemetryServiceShape'],
	['ICustomEndpointTelemetryService', 'NullEndpointTelemetryService'],
]) {
	const re = new RegExp('registerSingleton\\(\\s*' + id + '\\s*,\\s*' + impl + '\\s*,\\s*InstantiationType\\.Lazy\\s*\\)')
	assert.match(owner, re, `null owner registers ${id} -> ${impl} with InstantiationType.Lazy`)
}
assert.equal(/registerSingleton\([^)]*(?:Eager|Delayed)/.test(owner), false, 'null owner uses only Lazy registrations')
assert.equal(/class\s+\w+\s+implements/.test(owner), false, 'null owner does not define implementations (only token registration)')

// ---- 3) dsh.contribution.ts imports the owner -----------------
const contrib = read('workbench/contrib/dsh/browser/dsh.contribution.ts')
assert.ok(contrib.includes("import './stubs/dshNullProductServices.contribution.js';"), 'dsh.contribution.ts imports the null owner')
assert.ok(contrib.includes('dshNullProductServices.contribution'), 'dsh.contribution.ts carries the Q52 owner import')

// ---- 4) DshNullUpdateService moved electron-main -> common ----------------
assert.ok(existsSync(join(wb, 'platform/dsh/common/dshNullUpdateService.ts')), 'dshNullUpdateService.ts exists in platform/dsh/common')
assert.equal(existsSync(join(wb, 'platform/dsh/electron-main/dshNullUpdateService.ts')), false, 'old electron-main dshNullUpdateService.ts is gone')
const app = read('code/electron-main/app.ts')
assert.ok(app.includes("from '../../platform/dsh/common/dshNullUpdateService.js'"), 'app.ts imports DshNullUpdateService from platform/dsh/common')
assert.equal(app.includes('platform/dsh/electron-main/dshNullUpdateService'), false, 'app.ts has no old electron-main import')
assert.ok(app.includes('new DshNullUpdateService()'), 'main-side null update service wiring kept (app.ts:1259 area)')

// ---- 5) TS6192 minimal fix: os import gone, tsconfig untouched ------------
assert.equal(app.includes("import { hostname, release } from 'os';"), false, 'app.ts os import (TS6192) is removed')
assert.equal(/from ['"]os['"]/.test(app), false, 'no os import string remains in app.ts')

// ---- 6) mechanism files untouched (no W4.2 marker) -----------------------
for (const f of [
	'platform/instantiation/common/extensions.ts',
	'platform/instantiation/common/descriptors.ts',
	'platform/instantiation/common/instantiationService.ts',
]) {
	const t = read(f)
	assert.equal(t.includes('W4.2'), false, `mechanism file ${f} carries no W4.2 edit marker`)
	assert.ok(t.includes('registerSingleton') || t.includes('SyncDescriptor') || t.includes('_createServiceInstance'), `${f} is the expected mechanism file`)
}

// ---- 7) W3 bus not in the W4.2 change set: key contract files intact ----
const proto = read('platform/dsh/common/dshProtocol.ts')
assert.ok(proto.includes('/ide/bus') && proto.includes('DSH_SESSION_ROOT'), 'W3 bus path still in dshProtocol.ts')
assert.ok(proto.includes("'ide.bus'"), 'W3 bus capability name still in dshProtocol.ts')
assert.ok(existsSync(join(wb, 'workbench/contrib/dsh/browser/commands/dshIdeBus.ts')), 'W3 bus executor dshIdeBus.ts still present')
const ideBus = read('workbench/contrib/dsh/browser/commands/dshIdeBus.ts')
assert.ok(ideBus.includes('executeDshBusCommand'), 'W3 bus executor still exported')

console.log('OK W4.2 q52 trim: 3 entries Q52-CUT, 3 Lazy null owner registrations, import wired, common move + TS6192')
