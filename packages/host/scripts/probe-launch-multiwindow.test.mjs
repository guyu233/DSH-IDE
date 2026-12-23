#!/usr/bin/env node
/**
 * AO-17 P0 — /launch multi-window params (plan 33 §5.4).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const hostRoot = join(here, '..')
const repoRoot = join(here, '..', '..', '..')
const readHost = (p) => readFileSync(join(hostRoot, p), 'utf8')
const readRepo = (p) => readFileSync(join(repoRoot, p), 'utf8')
const { parseOpenBody } = await import('../src/adapters/dsh-channel/open-path.ts')

// legacy shape unchanged
assert.deepEqual(parseOpenBody('{"app":"dsh-ide"}'), { app: 'dsh-ide', path: '', focus: false, openSettings: false })
// new fields only when sent
const nw = parseOpenBody('{"app":"dsh-ide","path":"C:/w","newWindow":true}')
assert.equal(nw.newWindow, true); assert.equal(nw.path, 'C:/w'); assert.equal(nw.focus, false)
const bg = parseOpenBody('{"app":"dsh-ide","background":true}')
assert.equal(bg.background, true); assert.equal(bg.focus, false)
const both = parseOpenBody('{"app":"dsh-ide","focus":false,"newWindow":true,"background":true}')
assert.equal(both.newWindow, true); assert.equal(both.background, true); assert.equal(both.focus, false)
assert.equal(parseOpenBody('{"app":"dsh-ide","newWindow":"yes"}').newWindow, undefined, 'newWindow must be strict boolean')

const openRoutes = readHost('src/adapters/dsh-channel/open-routes.ts')
assert.match(openRoutes, /parsed\.newWindow === true \? \{ newWindow: true \}/, 'forwards newWindow to start')
assert.match(openRoutes, /parsed\.background === true \? \{ background: true \}/, 'forwards background to start')
assert.match(openRoutes, /\.\.\.\(windowId \? \{ windowId \} : \{\}\)/, 'returns windowId when known')
assert.match(openRoutes, /windowRegistry\.route\(path \? \{ workspace: path \} : \{\}/, 'resolves windowId from the window registry for this folder')

const controller = readHost('src/kernel/lifecycle/controller.ts')
assert.match(controller, /newWindow\?: boolean, background\?: boolean/, 'start options accept newWindow/background')
assert.match(controller, /const newWindow = startOptions\.newWindow === true/, 'newWindow read')
assert.match(controller, /const background = startOptions\.background === true/, 'background read')
assert.match(controller, /extraArgs\.push\('--new-window'\)/, 'passes --new-window')
assert.match(controller, /extraArgs\.push\('--dsh-background'\)/, 'passes --dsh-background')
assert.match(controller, /!openSettings && !newWindow && isEnsureOnlyFocus/, 'newWindow bypasses the ensure-only focus shortcut')

const common = readRepo('packages/workbench/src/vs/platform/environment/common/argv.ts')
const nodeArgv = readRepo('packages/workbench/src/vs/platform/environment/node/argv.ts')
assert.ok(common.includes("'dsh-background'?: boolean;"), 'common argv declares dsh-background')
assert.ok(nodeArgv.includes("'dsh-background': { type: 'boolean'"), 'node argv declares dsh-background')
assert.ok(common.includes("'new-window'?: boolean;"), 'new-window flag exists')

console.log('OK ao17 launch multi-window: parseOpenBody optional newWindow/background, open-routes forward + windowId, controller --new-window/--dsh-background extraArgs, argv flags')