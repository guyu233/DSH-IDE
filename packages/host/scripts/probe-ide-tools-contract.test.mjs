#!/usr/bin/env node
/**
 * Model-tool surface: §3 R8 capability-channel split.
 * `scm_status` is the only HOST-TOOL; the six IDE-capability names stay in
 * DshCapabilityHandlers / inbox and never enter tools.register. Auto-context
 * and capability hooks remain hooks, never tools.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { pluginRoot: root } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const autoSrc = readFileSync(join(root, 'src', 'adapters', 'dsh-channel', 'auto-context.ts'), 'utf8')
const policySrc = readFileSync(join(root, 'src', 'kernel', 'capability', 'policy.ts'), 'utf8')
const attachSrc = readFileSync(join(root, 'src', 'adapters', 'dsh-channel', 'agent-attach.ts'), 'utf8')
const toolsSrc = readFileSync(join(root, 'src', 'adapters', 'dsh-channel', 'agent-tools.ts'), 'utf8')

const CAP_NAMES = /ide_diagnostics|ide_buffers|ide_open_diff|ide_test_failures|ide_search_view|ide_terminal_tail|ide_scm_status/
const declaredTools = [...toolsSrc.matchAll(/name:\s*'([a-z_]+)'/g)].map(m => m[1])
assert.deepEqual(declaredTools, ['scm_status'], 'only scm_status is a HOST-TOOL')
const toolDefinitions = [...toolsSrc.matchAll(/defineTool\(\{([\s\S]*?)\n\t\}\)\)/g)].map(m => m[1])
for (const body of toolDefinitions) {
	assert.doesNotMatch(body, CAP_NAMES, 'IDE-CAP names must not be registered as tools')
}
const attachCode = attachSrc.replace(/\/\*[\s\S]*?\*\//g, '')
assert.match(attachCode, /inject\(\['tools'\]/, 'attach must open the tools inject fiber')
assert.match(attachCode, /const\s+tools\s*=\s*injected\.tools/, 'injected.tools must be captured synchronously')
assert.match(attachCode, /registerIdeTools\(tools,\s*inbox,\s*api\)/, 'attach must mount the HOST-TOOL with the captured service')
assert.doesNotMatch(attachCode, /registerIdeTools\(\s*ctx\s*,/, 'never pass live ctx after the inject fiber closes')
assert.doesNotMatch(attachCode, /inbox\.subscribePresence/, 'HOST-TOOL registration must have no presence gate')
assert.ok(attachSrc.includes('installIdeAutoContext'), 'attach must install auto-context')
assert.ok(autoSrc.includes('ide.format'), 'auto-context must ask ide.format (hook, not tool)')
assert.ok(autoSrc.includes('ide.diagnostics'), 'auto-context must ask ide.diagnostics after edits')
assert.ok(autoSrc.includes('systemPrompt') || autoSrc.includes('formatContextSnapshot'), 'auto-context must contribute system context')
assert.ok(autoSrc.includes('tools/pre-execute'), 'auto-context must refresh before tools')
assert.ok(autoSrc.includes('Selection:'), 'auto-context must format non-empty selection ranges')
assert.doesNotMatch(autoSrc, /setInterval\(/, 'auto-context must be event driven, not a heartbeat timer')
assert.match(policySrc, /CONTEXT_DIRTY_MIN_MS\s*=\s*400/, 'dirty refreshes are coalesced at 400 ms')
assert.match(autoSrc, /waitStable:\s*true/, 'Wave 2 ROOT: IDE marker-stable diagnostics')
assert.match(autoSrc, /Last edited:/, 'Wave 2 last-edited path in systemPrompt')

const { repoRoot: ideRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
// Wave 4 (WB-Q6/Q24): the standalone Inline Edit PeekView widget is retired.
assert.equal(existsSync(join(ideRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/ai/dshInlineEditWidget.ts')), false, 'Inline Edit widget file is removed')
assert.equal(existsSync(join(ideRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/ai/media/dshInlineEdit.css')), false, 'Inline Edit CSS is removed')

const fixAi = readFileSync(join(ideRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshSessionAi.ts'), 'utf8')
assert.match(fixAi, /range\.isEmpty\(\)/, 'Fix must expand only empty marker ranges')
assert.doesNotMatch(fixAi, /autoGenerate:\s*true/, 'Fix must not open the retired Inline Edit preview')
assert.doesNotMatch(fixAi, /PeekViewWidget|DshInlineEditWidget/, 'Fix must not reference the retired widget')
assert.match(fixAi, /kind:\s*'inlineEdit'/, 'Fix reuses the general single-shot slot (wire key inlineEdit kept)')
assert.match(fixAi, /notification\.prompt\(/, 'Fix offers an explicit Apply action instead of blind apply')
assert.match(fixAi, /getVersionId\(\) !== versionId/, 'Fix Apply must guard model version')
assert.match(fixAi, /executeEdits\('dsh\.fixWithSession'/, 'Fix applies only from the user-chosen Apply action')
assert.doesNotMatch(fixAi, /intersecting\.startLine - 1/, 'Fix must not always expand ±1 line')
assert.doesNotMatch(fixAi, /id:\s*'dsh\.inlineEdit'/, 'dsh.inlineEdit is not registered')
assert.doesNotMatch(fixAi, /id:\s*'dsh\.terminalGenerate'/, 'dsh.terminalGenerate is not registered')
assert.match(fixAi, /id:\s*DSH_ADD_TO_SESSION_COMMAND_ID/, 'unified dsh.addToSession command is registered')
const addTo = readFileSync(join(ideRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshAddToSession.ts'), 'utf8')
assert.match(addTo, /DSH_ADD_TO_SESSION_COMMAND_ID = 'dsh\.addToSession'/, 'unified command id is dsh.addToSession')
assert.match(fixAi, /KeyMod\.CtrlCmd \| KeyMod\.Shift \| KeyCode\.KeyK/, 'Cmd/Ctrl+Shift+K now belongs to the unified add-to-session command')

const tab = readFileSync(join(ideRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/ai/dshInlineCompletions.contribution.ts'), 'utf8')
assert.match(tab, /fill-in-the-middle|<MID>/, 'Tab must use FIM-style prompting')
assert.match(tab, /stripSuffixOverlap/, 'Tab must strip suffix echo')
assert.match(tab, /clearCache/, 'Tab cache must clear on document change')
assert.match(tab, /model\.getVersionId\(\) !== versionId/, 'Tab ROOT: drop stale completions after edit')
assert.match(tab, /debounceDelayMs = 250/, 'Tab debounce tightened for Wave 2')

const formatHandler = readFileSync(join(ideRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts'), 'utf8')
assert.match(formatHandler, /FormattingMode\.Silent/, 'ide.format ROOT: Silent model format')
assert.match(formatHandler, /createModelReference/, 'ide.format ROOT: no openEditor focus steal')
assert.doesNotMatch(formatHandler, /editor\.action\.formatDocument/, 'ide.format must not use command focus path')
assert.match(formatHandler, /waitMarkersStable|waitStable/, 'ide.diagnostics ROOT: marker-event settle')
assert.match(formatHandler, /lastEditedPath/, 'ide.context must echo lastEditedPath')

console.log('OK ide tools contract: scm_status HOST-TOOL; IDE-CAP/auto-context hooks stay off tools.register')
