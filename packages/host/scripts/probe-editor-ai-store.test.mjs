#!/usr/bin/env node
/**
 * Editor-AI slot persistence + route registration.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const home = mkdtempSync(join(tmpdir(), 'dsh-ide-editor-ai-'))
const env = { ...process.env, DSH_HOME: home }

try {
	const {
		normalizeEditorAiSlot,
		readEditorAiState,
		writeEditorAiState,
		getEditorAiPolicy,
		EDITOR_AI_KINDS,
	} = await import(pathToFileURL(join(root, 'src/adapters/dsh-channel/editor-ai-store.ts')).href)

	assert.deepEqual(EDITOR_AI_KINDS, ['tab', 'inlineEdit'])
	assert.equal(normalizeEditorAiSlot(null), null)
	assert.equal(normalizeEditorAiSlot({ provider: 'p', model: '' }), null)
	assert.deepEqual(
		normalizeEditorAiSlot({ provider: 'p', model: 'm', reasoningEffort: 'low' }),
		{ provider: 'p', model: 'm', reasoningEffort: 'low' },
	)

	assert.deepEqual(readEditorAiState(env), { tab: null, inlineEdit: null })
	const written = writeEditorAiState({
		tab: { provider: 'deepseek', model: 'chat', reasoningEffort: 'low' },
	}, env)
	assert.equal(written.ok, true)
	assert.deepEqual(written.tab, { provider: 'deepseek', model: 'chat', reasoningEffort: 'low' })
	assert.equal(written.inlineEdit, null)

	const policy = getEditorAiPolicy(env)
	assert.deepEqual(policy.tab, written.tab)
	assert.equal(policy.inlineEdit, null)

	const cleared = writeEditorAiState({ tab: null, inlineEdit: { provider: 'x', model: 'y' } }, env)
	assert.equal(cleared.ok, true)
	assert.equal(cleared.tab, null)
	assert.deepEqual(cleared.inlineEdit, { provider: 'x', model: 'y' })

	const bad = writeEditorAiState({ tab: { provider: 'only' } }, env)
	assert.equal(bad.ok, false)
	assert.equal(bad.code, 'bad-request')

	const pathsSrc = readFileSync(join(root, 'src/adapters/dsh-channel/paths.ts'), 'utf8')
	assert.match(pathsSrc, /editorAi:\s*`\$\{SESSION_ROOT\}\/editor-ai`/)
	const sessionSrc = readFileSync(join(root, 'src/adapters/dsh-channel/session.ts'), 'utf8')
	assert.match(sessionSrc, /createEditorAiRouteHandlers/)
	assert.match(sessionSrc, /SESSION_PATHS\.editorAi/)

	console.log('OK editor-ai store: normalize, persist, clear, route wired')
} finally {
	rmSync(home, { recursive: true, force: true })
}
