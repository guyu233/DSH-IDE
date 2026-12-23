#!/usr/bin/env node
/**
 * AO-16 — workbench.action.configureLocale is gated in the DSH-IDE shell.
 * DSH locale.preference is the single language source; the VS Code language-pack
 * picker must not open a second switch when the DSH theme bridge is installed.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const here = import.meta.dirname
const repo = join(here, '..', '..', '..')
const src = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/contrib/localization/common/localizationsActions.ts'), 'utf8')
assert.ok(src.includes("import { getDshThemeBridge } from '../../../services/dshShell/common/dshThemeBridge.js';"), 'imports the DSH theme bridge')
assert.ok(src.includes('getDshThemeBridge() !== undefined'), 'gates on the IDE shell bridge')
assert.ok(src.includes('dshConfigureLocale'), 'notification points at DSH settings')
const i = src.indexOf('public async run(accessor: ServicesAccessor): Promise<void> {\n\t\tconst languagePackService')
const gateAt = src.indexOf('getDshThemeBridge() !== undefined')
const langAt = src.indexOf('languagePackService.getInstalledLanguages()')
assert.ok(gateAt > 0 && gateAt < langAt, 'gate runs before any language-pack query/picker')
console.log('OK ao16 configureLocale gate: IDE shell (DSH theme bridge) skips VS Code language-pack picker, points at DSH settings')