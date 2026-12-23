#!/usr/bin/env node
/**
 * Wave 4 (WB-Q6 / WB-Q24) editor-AI surface convergence + typed errors + lifecycle.
 *
 * Static contract guard:
 *  - standalone Inline Edit PeekView widget / CSS and terminal generate are retired
 *    (no aliases, no command ids, no menu/quick-input prompt);
 *  - `dsh.addToSession` is the unified command; Cmd/Ctrl+Shift+K belongs to it;
 *  - selection attach is ONE line-numbered file reference (chip-only request);
 *  - editor-AI second slot is renamed in copy only; wire/storage key stays `inlineEdit`;
 *  - complete() errors carry typed codes; GET failure → `slots-unavailable`, no
 *    fallback default and no lazy POST; only an empty saved slot uses the default;
 *  - `__DSH_FILE_UPLOAD__` is restored on dispose/failure;
 *  - Tab per-editor listeners are released with the editor; settings catalog retry
 *    is bounded and never re-GETs the saved slots.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..', '..')
const read = (rel) => readFileSync(join(repo, rel), 'utf8')

const wb = 'packages/workbench/src/vs/workbench/contrib/dsh/browser'
const aiDir = wb + '/ai'
const cmdDir = wb + '/commands'

// 1. Retired surfaces are gone (files + command ids + menus + quick input)
assert.equal(existsSync(join(repo, aiDir, 'dshInlineEditWidget.ts')), false, 'DshInlineEditWidget is deleted')
assert.equal(existsSync(join(repo, aiDir, 'media/dshInlineEdit.css')), false, 'dshInlineEdit.css is deleted')

const sessionAi = read(cmdDir + '/dshSessionAi.ts')
const commands = read(cmdDir + '/dshCommands.ts')
const addToSession = read(cmdDir + '/dshAddToSession.ts')
const affordance = read(aiDir + '/dshSelectionAffordance.ts')
const allCmd = sessionAi + '\n' + commands + '\n' + addToSession + '\n' + affordance
for (const retired of ['dsh.inlineEdit', 'dsh.terminalGenerate']) {
	assert.equal(allCmd.includes(`id: '${retired}'`), false, `${retired} command is not registered`)
}
assert.doesNotMatch(allCmd, /DshInlineEditWidget|dshInlineEdit\.css/, 'no code references the retired widget/CSS')
assert.doesNotMatch(sessionAi, /IQuickInputService|quickInput\.input\(/, 'terminal generate QuickInput prompt is retired')
assert.doesNotMatch(sessionAi, /sendText\(command, false\)/, 'terminal generate sendText path is retired')
assert.doesNotMatch(sessionAi, /title: localize2\('dsh\.terminalGenerate'/, 'terminal generate menu/action entry is retired')
assert.doesNotMatch(affordance, /executeCommand\('dsh\.inlineEdit'\)/, 'selection affordance has no Inline Edit button')
assert.match(affordance, /executeCommand\('dsh\.addToSession'\)/, 'selection affordance uses the unified command')

// 2. Unified command + keybinding + retained ids
assert.match(addToSession, /export const DSH_ADD_TO_SESSION_COMMAND_ID = 'dsh\.addToSession'/, 'unified command id is dsh.addToSession')
assert.match(sessionAi, /id: DSH_ADD_TO_SESSION_COMMAND_ID/, 'unified command is registered')
assert.match(sessionAi, /KeyMod\.CtrlCmd \| KeyMod\.Shift \| KeyCode\.KeyK/, 'Cmd/Ctrl+Shift+K moved from old Inline Edit to the unified command')
assert.match(sessionAi, /id: 'dsh\.fixWithSession'/, 'dsh.fixWithSession id retained')
assert.match(sessionAi, /id: 'dsh\.suggestAtCursor'/, 'dsh.suggestAtCursor retained')
for (const id of ['dsh.sendSelection', 'dsh.sendFile', 'dsh.sendFolder', 'dsh.sendDiagnostics', 'dsh.sendDiff', 'dsh.sendTerminal']) {
	assert.ok(commands.includes(`id: '${id}'`), `${id} retained in dshCommands`)
}
assert.match(sessionAi, /id: 'dsh\.sendSelectionFromSearch'/, 'dsh.sendSelectionFromSearch retained')
assert.match(sessionAi, /export function activeEditorHasFixableMarkers/, 'fixable-marker helper retained')

// 3. Fix = single-shot ctx.llm + notification, no floating widget
assert.match(sessionAi, /editorAi\.complete\(\{[\s\S]*?kind: 'inlineEdit'/, 'Fix uses one-shot complete with the general slot')
assert.match(sessionAi, /notification\.prompt\(/, 'Fix offers explicit Apply via notification')
assert.match(sessionAi, /getVersionId\(\) !== versionId/, 'Fix Apply guards the model version')
assert.doesNotMatch(sessionAi, /autoGenerate:\s*true/, 'Fix no longer opens the retired Inline Edit preview')

// 4. Selection attach = one line-numbered reference (chip-only), no Quote summary
const compose = read(cmdDir + '/dshCompose.ts')
const selectionFn = compose.slice(compose.indexOf('export async function attachSelectionIntoDsh'))
const selectionBody = selectionFn.slice(0, selectionFn.indexOf('\n}\n') + 3)
assert.match(selectionBody, /tryAtomicAttachSelection\(services, api, \{[\s\S]*path: facts\.path[\s\S]*kind: 'file'[\s\S]*lineStart: facts\.startLine[\s\S]*lineEnd: facts\.endLine/, 'selection attaches via chip-only attachSelection with line range')
assert.doesNotMatch(selectionBody, /summary|text: facts\.text|insertQuote/, 'selection attach no longer inserts a Quote or summary')
assert.match(selectionBody, /tryAtomicAttachSelection/, 'selection attach keeps busy retry/queue through atomic attach')
assert.match(compose, /export async function attachNamedQuoteIntoDsh/, 'named quote attach kept for Diagnostics/Diff/Terminal')
assert.match(addToSession, /attachNamedQuoteIntoDsh\([\s\S]*?\{ path, kind: 'file', lineStart, lineEnd \}/, 'Diagnostics keeps atomic Chip+Quote')
assert.match(addToSession, /detail: `L\$\{range\}`/, 'Diagnostics quote summary keeps L… detail')

// 5. Settings slots: copy renamed, wire/storage keys kept
const hostI18n = read('packages/host/catalog/src/10-i18n.ts')
// AO stage 4 (§7.5 ②): the Workbench mirror dshIdeNls.ts was removed (no runtime importer);
// the Host catalog copy stays the single copy source.
for (const src of [hostI18n]) {
	assert.ok(src.includes('单次生成'), 'zh label reflects the general single-shot slot')
	assert.ok(src.includes('Single-shot generation'), 'en label reflects the general single-shot slot')
	assert.ok(src.includes('editorAiInlineEdit:'), 'editorAiInlineEdit NLS key kept')
	assert.ok(src.includes('errorSlotsUnavailable'), 'slots-unavailable message key present')
}
const settingsUi = read('packages/workbench/src/vs/dsh/surfaces/settings/browser/settingsSectionUi.ts')
assert.match(settingsUi, /fetchEditorAiSlots\(\)/, 'settings row still GETs the slots')
assert.match(settingsUi, /loadEditorAiCatalog\(remote, llm\)/, 'settings row loads the catalog')
assert.match(settingsUi, /\['tab', 'inlineEdit'\]|tab: null, inlineEdit: null/, 'settings state keeps the inlineEdit wire key')
assert.match(settingsUi, /backoffMs = \[250, 500, 1000, 2000\]/, 'catalog retry uses bounded backoff')
assert.match(settingsUi, /tries < backoffMs\.length/, 'catalog retry is bounded (no 40×250 ms loop)')
assert.doesNotMatch(settingsUi, /tries < 40/, 'unbounded 40-try polling is gone')

// 6. Typed error codes: catalog side
const composer = read('packages/host/catalog/src/40-composer.ts')
for (const code of ['slots-unavailable', 'llm-unavailable', 'no-model', 'empty-prompt', 'stream-error', 'aborted']) {
	assert.ok(composer.includes(`'${code}'`), `40-composer uses typed code ${code}`)
}
assert.match(composer, /function editorAiError\(code, message\)/, 'typed error helper exists')
assert.match(composer, /slots = await fetchEditorAiSlots\(\)[\s\S]*?catch \(error\) \{[\s\S]*?throw editorAiError\(\s*'slots-unavailable'/, 'GET slots failure throws slots-unavailable')
const routeFn = composer.slice(composer.indexOf('async function resolveEditorAiRoute'))
const catchIdx = routeFn.indexOf('slots-unavailable')
const fallbackIdx = routeFn.indexOf('resolveCatalogDefaultRoute')
assert.ok(catchIdx >= 0 && catchIdx < fallbackIdx, 'GET failure returns before any catalog-default fallback/lazy persist')
const lazyPersist = routeFn.indexOf('lazyPersistEditorAiSlot')
assert.ok(lazyPersist > fallbackIdx, 'lazy persist only runs after a successful GET with an empty slot')

// 7. Workbench service: typed wrapper, no fake synchronous isAvailable readiness gate
const svcCommon = read('packages/workbench/src/vs/workbench/services/dshEditorAi/common/dshEditorAi.ts')
const svc = read('packages/workbench/src/vs/workbench/services/dshEditorAi/browser/dshEditorAiService.ts')
assert.match(svcCommon, /export class DshEditorAiError extends Error/, 'DshEditorAiError class exists')
for (const code of ['llm-unavailable', 'no-model', 'empty-prompt', 'stream-error', 'aborted', 'slots-unavailable']) {
	assert.ok(svcCommon.includes(`'${code}'`), `DshEditorAiErrorCode includes ${code}`)
}
assert.match(svc, /throw new DshEditorAiError\(code, message\)/, 'service re-wraps bridge errors with a typed code')
assert.match(svcCommon, /hasBridge\(\): boolean/, 'service exposes a shape-only hasBridge probe')
assert.doesNotMatch(svcCommon, /isAvailable\(\)\s*:/, 'no synchronous isAvailable readiness method')
const tab = read(aiDir + '/dshInlineCompletions.contribution.ts')
assert.match(tab, /if \(!this\.editorAi\.hasBridge\(\)\)/, 'Tab only early-exits on a missing bridge shape')
assert.match(tab, /this\.onError\?\.\(error\)/, 'Tab reports real completion failures instead of swallowing them')
assert.match(tab, /editorAiErrorCode\(error\)/, 'Tab classifies failures by typed code')
assert.doesNotMatch(tab, /editorAi\.isAvailable\(\)/, 'Tab no longer gates on fake availability')
const fix = sessionAi
assert.match(fix, /editorAi\.hasBridge\(\)/, 'Fix checks only the bridge shape up front')
assert.match(fix, /error instanceof Error \? error\.message : String\(error\)/, 'Fix surfaces the real failure reason')

// 8. Built catalog client carries the typed codes
const client = read('packages/host/catalog/client.js')
for (const code of ['slots-unavailable', 'llm-unavailable', 'no-model', 'empty-prompt', 'stream-error', 'aborted']) {
	assert.ok(client.includes(`'${code}'`) || client.includes(`"${code}"`), `built catalog/client.js carries typed code ${code}`)
}

// 9. Lifecycle: per-editor listener released on editor dispose
assert.match(tab, /editor\.onDidDispose\(\(\) => \{[\s\S]*?change\.dispose\(\)/, 'Tab content listener is disposed with the editor')
assert.match(tab, /onCodeEditorAdd\(editor => attach\(editor\)\)/, 'new editors attach the same disposable listener')

// 10. dshNativeShell saves and restores __DSH_FILE_UPLOAD__
const shell = read('packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts')
assert.match(shell, /Object\.getOwnPropertyDescriptor\(globalThis, DSH_FILE_UPLOAD_GLOBAL\)/, 'shell saves the previous upload hook descriptor')
assert.match(shell, /const restoreFileUpload = \(\): void => \{[\s\S]*?delete \(globalThis as Record<string, unknown>\)\[DSH_FILE_UPLOAD_GLOBAL\]/, 'restore deletes an originally absent hook')
assert.match(shell, /Object\.defineProperty\(globalThis, DSH_FILE_UPLOAD_GLOBAL, originalFileUpload\)/, 'restore reinstates a pre-existing hook')
const restoreCalls = (shell.match(/restoreFileUpload\(\)/g) || []).length
assert.ok(restoreCalls >= 2, 'restoreFileUpload is called on failure and on dispose')
assert.match(shell, /bootFailed: true \};?[\s\S]*?restoreFileUpload\(\)/, 'restoreFileUpload is called before boot failure returns') || assert.match(shell, /restoreFileUpload\(\);\s*\n\s*const message = error instanceof Error/, 'boot failure restores the upload hook')
assert.match(shell, /chrome\.dispose\(\);\s*\n\s*restoreFetch\(\);\s*\n\s*restoreFileUpload\(\)/, 'dispose restores the upload hook')

// 11. Preload still exposes __DSH_HOST_PATHS__ (three-gesture root)
const preload = read('packages/workbench/src/vs/base/parts/sandbox/electron-browser/preload.ts')
assert.match(preload, /exposeInMainWorld\('__DSH_HOST_PATHS__'/, 'preload installs the host-path bridge')
assert.match(preload, /getPathForFile\(file\)/, 'preload uses webUtils.getPathForFile for picked/dropped files')

// 12. IDE-CAP stays a fixed closed set (no new capability channel)
const handlers = read(wb + '/capabilities/dshCapabilityHandlers.ts')
const capNames = [...handlers.matchAll(/case '(ide\.[A-Za-z_]+)':/g)].map(m => m[1])
const known = new Set([
	'ide.context', 'ide.diagnostics', 'ide.openFile', 'ide.showDiff', 'ide.buffers',
	'ide.format', 'ide.testFailures', 'ide.searchView', 'ide.scmStatus', 'ide.terminalTail', 'ide.bus',
	// AO-17 P1 batch 16: windowless ide.statPath (plan 33 §6.3) — joins the existing IDE-CAP set; no new channel.
	'ide.statPath',
])
assert.ok(capNames.length > 0, 'capability handlers still declare names')
for (const name of capNames) {
	assert.ok(known.has(name), `unexpected capability ${name} (fixed closed set)`)
}
const hostCapRegistry = read('packages/host/src/kernel/bridge/command-registry.ts')
assert.match(hostCapRegistry, /IDE_CAPABILITY_REGISTRY = \[/, 'Host outbound capability registry kept')
for (const forbidden of ["'read'", "'edit'", "'bash'", "'lsp'"]) {
	assert.equal(handlers.includes(`case ${forbidden}:`), false, `no parallel ${forbidden} capability handler`)
}

console.log('OK wave4 AI convergence: retired surfaces gone, unified addToSession, chip-only selection, typed codes, upload-hook restore, listener lifecycle')
