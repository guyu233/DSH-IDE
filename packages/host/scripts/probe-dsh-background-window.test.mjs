#!/usr/bin/env node
/**
 * AO-17 P0 — --dsh-background never steals focus (window-layer consumer).
 * windowImpl: focus() returns early when dsh-background is set; construction uses
 * options.show=false; setReady() calls showInactive() (not show()/focus()).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const here = import.meta.dirname
const workbench = join(here, '..', '..', '..', 'packages', 'workbench', 'src', 'vs', 'platform', 'windows', 'electron-main', 'windowImpl.ts')
const impl = readFileSync(workbench, 'utf8')
const focusAt = impl.indexOf('focus(options?: { mode: FocusMode }): void {')
const after = impl.slice(focusAt, focusAt + 900)
assert.ok(after.includes("this.environmentMainService.args['dsh-background'] === true"), 'focus() checks the background flag')
assert.match(after, /dsh-background'\] === true\) \{\s*return;/, 'focus() returns early for background launch')
assert.ok(/if \(dshBackground\) \{\s*options\.show = false;/.test(impl), 'construction hides the window for background launch')
assert.ok(/showInactive\(\);/.test(impl), 'ready shows the window without activating it')
assert.ok(impl.includes('--dsh-background') || impl.includes("args['dsh-background']"), 'flag name is the argv dsh-background')
const argv = readFileSync(join(here, '..', '..', '..', 'packages', 'workbench', 'src', 'vs', 'platform', 'environment', 'common', 'argv.ts'), 'utf8')
assert.ok(argv.includes("'dsh-background'?: boolean;"), 'common argv declares dsh-background')
const ctrl = readFileSync(join(here, '..', 'src', 'kernel', 'lifecycle', 'controller.ts'), 'utf8')
assert.ok(ctrl.includes("extraArgs.push('--dsh-background')"), 'controller forwards --dsh-background')
console.log('OK ao17 dsh-background window consumer: focus() early-return, show=false construction, showInactive on ready, argv+controller wired')