#!/usr/bin/env node
/**
 * W4.3 — deep-rework immutable contract gate (mechanical, static/snapshot).
 *
 * Locks the four contract classes W4 touched, using the W4.2 contract-before/after
 * result and current source as the baseline:
 *   1. update/telemetry command ids
 *   2. keybinding / when context key names
 *   3. settings.json configuration keys
 *   4. view state keys / JSON shape
 * plus the W3 dsh bus contract files.
 *
 * Scope is deliberately limited to the W4-related directories/files
 * (contrib/update|telemetry, services/update|telemetry, platform/update|telemetry
 * contract files, textEditor view-state key) + the W3 bus files — NOT the whole
 * VS Code registration surface (no global false positives).
 *
 * Baseline: packages/host/scripts/w4-immutable-contract.baseline.json
 * (generated from W4.2 contract-after + current source, 2026-12-17).
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..', '..')
const wb = join(repo, 'packages/workbench/src/vs')
const baseline = JSON.parse(readFileSync(join(here, 'w4-immutable-contract.baseline.json'), 'utf8'))

function walk(dir, acc = []) {
	for (const e of readdirSync(dir)) {
		const p = join(dir, e)
		const st = statSync(p)
		if (st.isDirectory()) walk(p, acc)
		else if (/\.(ts|js|json)$/.test(e)) acc.push(p)
	}
	return acc
}
function linesOf(files, re) {
	const out = []
	for (const f of files) {
		const t = readFileSync(f, 'utf8').split(/\r?\n/)
		for (let i = 0; i < t.length; i++) if (re.test(t[i])) out.push(relative(repo, f).split(sep).join('/') + ':' + (i + 1) + ':' + t[i].trim())
	}
	return out.sort()
}
const sha = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex')

const updDirs = baseline.scope.updateDirs.map(d => join(repo, d))
const extra = baseline.scope.extraFiles.map(p => join(repo, p))
const all = [...new Set([...updDirs.flatMap(d => walk(d)), ...extra])]

const cur = {
	commandId: linesOf(all, /CommandsRegistry\.registerCommand|registerAction2\(/),
	keybindingWhen: linesOf(all, /registerKeybindingRule|KeybindingsRegistry\.register|ContextKeyExpr|RawContextKey|when:/),
	settingsKey: linesOf(all, /registerConfiguration|configurationRegistry\.|'update\.[a-zA-Z]+':|'telemetry\.[a-zA-Z]+':/),
	viewState: linesOf(all, /viewState|textEditorViewState|lastKnownVersion|updateNotificationTime/),
}

for (const k of Object.keys(cur)) {
	assert.equal(cur[k].length, baseline.categories[k].count, `${k} line count changed vs baseline`)
	assert.equal(sha(cur[k]), baseline.categories[k].sha256, `${k} line set changed vs baseline (immutable contract broken)`)
}

// Required ids must still be present in the live source (semantic keys, not just count).
const allText = all.map(f => readFileSync(f, 'utf8')).join('\n')
for (const id of baseline.requiredIds.commands) assert.ok(allText.includes(id), `required command id missing: ${id}`)
for (const key of baseline.requiredIds.contextKeys) assert.ok(allText.includes(key), `required when context key missing: ${key}`)
for (const key of baseline.requiredIds.settingsKeys) assert.ok(allText.includes(key), `required settings key missing: ${key}`)
for (const key of baseline.requiredIds.viewKeys) assert.ok(allText.includes(key), `required view state key missing: ${key}`)

// W3 dsh bus contract files must remain intact (not part of W4.2/W4.3 edits).
const w3Proto = readFileSync(join(wb, 'platform/dsh/common/dshProtocol.ts'), 'utf8')
for (const s of baseline.requiredIds.w3) assert.ok(w3Proto.includes(s), `W3 bus contract string missing: ${s}`)
const w3Bus = readFileSync(join(wb, 'workbench/contrib/dsh/browser/commands/dshIdeBus.ts'), 'utf8')
assert.ok(w3Bus.includes('executeDshBusCommand'), 'W3 dsh bus executor missing')
const w3Bridge = readFileSync(join(repo, 'packages/host/src/kernel/bridge/bus.ts'), 'utf8')
assert.ok(w3Bridge.includes('BUS_ERROR_CODES'), 'kernel bridge 9-code set missing')

// Scope sanity: baseline covers only the W4-related set (not whole-repo registration).
assert.ok(baseline.scope.updateDirs.length === 4, 'baseline scope stays W4-related (4 dirs)')
assert.ok(baseline.scope.extraFiles.length === 4, 'baseline scope stays W4-related (4 files)')

console.log(
	'OK W4 immutable contract: 4 categories unchanged vs baseline — commandId ' +
	cur.commandId.length + ', keybindingWhen ' + cur.keybindingWhen.length +
	', settingsKey ' + cur.settingsKey.length + ', viewState ' + cur.viewState.length,
)
