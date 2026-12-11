#!/usr/bin/env node
/**
 * Model-tool surface: §2 seven tools (docs/DSH-IDE-给DSH补充能力.md §2, M4).
 * Auto-context / capability hooks stay hooks, never tools; the registration
 * surface itself is pinned by probe-ide-tools-registration.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const autoSrc = readFileSync(join(root, 'agent', 'auto-context.mjs'), 'utf8')
const attachSrc = readFileSync(join(root, 'agent', 'attach.mjs'), 'utf8')

assert.equal(existsSync(join(root, 'agent', 'tools.js')), true, 'agent/tools.js must exist (§2 M4)')
assert.match(attachSrc, /inject\(\['tools'\]/, 'attach must inject the tools service')
assert.match(attachSrc, /registerIdeTools/, 'attach must delegate registration to tools.js')
assert.ok(attachSrc.includes('installIdeAutoContext'), 'attach must install auto-context')
assert.ok(autoSrc.includes('ide.format'), 'auto-context must ask ide.format (hook, not tool)')
assert.ok(autoSrc.includes('ide.diagnostics'), 'auto-context must ask ide.diagnostics after edits')
assert.ok(autoSrc.includes('systemPrompt') || autoSrc.includes('formatContextSnapshot'), 'auto-context must contribute system context')
assert.ok(autoSrc.includes('tools/pre-execute'), 'auto-context must refresh before tools')
assert.ok(autoSrc.includes('Selection:'), 'auto-context must format non-empty selection ranges')
assert.doesNotMatch(autoSrc, /setInterval\(/, 'auto-context must be event/presence driven, not a heartbeat timer')
assert.match(autoSrc, /CONTEXT_DIRTY_MIN_MS\s*=\s*400/, 'dirty refreshes are coalesced at 400 ms')
assert.match(autoSrc, /waitStable:\s*true/, 'Wave 2 ROOT: IDE marker-stable diagnostics')
assert.match(autoSrc, /Last edited:/, 'Wave 2 last-edited path in systemPrompt')

const ideRoot = join(root, '..')
const inlineEdit = readFileSync(join(ideRoot, 'src/vs/workbench/contrib/dsh/browser/ai/dshInlineEditWidget.ts'), 'utf8')
assert.match(inlineEdit, /EmbeddedDiffEditorWidget/, 'Inline Edit ROOT: EmbeddedDiffEditor preview')
assert.match(inlineEdit, /PeekViewWidget/, 'Inline Edit ROOT: PeekView host')
assert.match(inlineEdit, /baseVersionId/, 'Inline Edit Accept must guard model version')
assert.match(inlineEdit, /onDelta/, 'Inline Edit streams into modified model')

const fixAi = readFileSync(join(ideRoot, 'src/vs/workbench/contrib/dsh/browser/commands/dshSessionAi.ts'), 'utf8')
assert.match(fixAi, /range\.isEmpty\(\)/, 'Fix must expand only empty marker ranges')
assert.match(fixAi, /autoGenerate:\s*true/, 'Fix ROOT: opens Inline Edit preview, not blind apply')
assert.doesNotMatch(fixAi, /executeEdits\('dsh\.fixWithSession'/, 'Fix must not apply without preview')
assert.doesNotMatch(fixAi, /intersecting\.startLine - 1/, 'Fix must not always expand ±1 line')

const tab = readFileSync(join(ideRoot, 'src/vs/workbench/contrib/dsh/browser/ai/dshInlineCompletions.contribution.ts'), 'utf8')
assert.match(tab, /fill-in-the-middle|<MID>/, 'Tab must use FIM-style prompting')
assert.match(tab, /stripSuffixOverlap/, 'Tab must strip suffix echo')
assert.match(tab, /clearCache/, 'Tab cache must clear on document change')
assert.match(tab, /model\.getVersionId\(\) !== versionId/, 'Tab ROOT: drop stale completions after edit')
assert.match(tab, /debounceDelayMs = 250/, 'Tab debounce tightened for Wave 2')

const formatHandler = readFileSync(join(ideRoot, 'src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts'), 'utf8')
assert.match(formatHandler, /FormattingMode\.Silent/, 'ide.format ROOT: Silent model format')
assert.match(formatHandler, /createModelReference/, 'ide.format ROOT: no openEditor focus steal')
assert.doesNotMatch(formatHandler, /editor\.action\.formatDocument/, 'ide.format must not use command focus path')
assert.match(formatHandler, /waitMarkersStable|waitStable/, 'ide.diagnostics ROOT: marker-event settle')
assert.match(formatHandler, /lastEditedPath/, 'ide.context must echo lastEditedPath')

console.log('OK ide tools contract: §2 tools module wired; auto-context/capability hooks stay hooks')
