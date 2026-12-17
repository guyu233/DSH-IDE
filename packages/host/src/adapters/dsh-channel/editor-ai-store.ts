/**
 * Editor AI model slots for Tab / Inline Edit (and Fix / terminal NL → inlineEdit).
 *
 * Persists under `$DSH_HOME/dsh-ide-editor-ai.json`. Empty / invalid slots mean
 * the client resolves first catalog model + min reasoning effort at complete time.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { dshHome } from '../../shared/dsh-home.ts'
import { trace } from '../../shared/trace.ts'

export const EDITOR_AI_KINDS = Object.freeze(['tab', 'inlineEdit'])

const STATE_FILE = 'dsh-ide-editor-ai.json'
const STATE_VERSION = 1
const MAX_FIELD = 200

/**
 * @param {unknown} value
 * @returns {{ provider: string, model: string, reasoningEffort?: string } | null}
 */
export function normalizeEditorAiSlot(value) {
	if (!value || typeof value !== 'object') return null
	const provider = typeof value.provider === 'string' ? value.provider.trim() : ''
	const model = typeof value.model === 'string' ? value.model.trim() : ''
	if (!provider || !model || provider.length > MAX_FIELD || model.length > MAX_FIELD) return null
	const effortRaw = value.reasoningEffort
	const reasoningEffort = typeof effortRaw === 'string' && effortRaw.trim().length > 0
		&& effortRaw.trim().length <= MAX_FIELD
		? effortRaw.trim()
		: undefined
	return reasoningEffort !== undefined
		? { provider, model, reasoningEffort }
		: { provider, model }
}

function statePath(env = process.env) {
	return join(dshHome(env), STATE_FILE)
}

/**
 * @returns {{ tab: object | null, inlineEdit: object | null }}
 */
export function readEditorAiState(env = process.env) {
	const path = statePath(env)
	if (!existsSync(path)) {
		return { tab: null, inlineEdit: null }
	}
	try {
		const raw = JSON.parse(readFileSync(path, 'utf8'))
		return {
			tab: normalizeEditorAiSlot(raw?.tab),
			inlineEdit: normalizeEditorAiSlot(raw?.inlineEdit),
		}
	} catch (error) {
		trace(`editor-ai state unreadable (${error?.message ?? error}); treating as unset`)
		return { tab: null, inlineEdit: null }
	}
}

/**
 * Merge-write one or both slots. Omitted keys keep previous values; explicit null clears.
 * @param {unknown} body
 * @returns {{ ok: true, tab: object | null, inlineEdit: object | null } | { ok: false, code: string, error: string }}
 */
export function writeEditorAiState(body, env = process.env) {
	if (!body || typeof body !== 'object') {
		return { ok: false, code: 'bad-request', error: 'request body must be a JSON object' }
	}
	const current = readEditorAiState(env)
	let tab = current.tab
	let inlineEdit = current.inlineEdit

	if (Object.prototype.hasOwnProperty.call(body, 'tab')) {
		if (body.tab === null) {
			tab = null
		} else {
			const next = normalizeEditorAiSlot(body.tab)
			if (!next) {
				return { ok: false, code: 'bad-request', error: 'tab must be { provider, model, reasoningEffort? } or null' }
			}
			tab = next
		}
	}
	if (Object.prototype.hasOwnProperty.call(body, 'inlineEdit')) {
		if (body.inlineEdit === null) {
			inlineEdit = null
		} else {
			const next = normalizeEditorAiSlot(body.inlineEdit)
			if (!next) {
				return {
					ok: false,
					code: 'bad-request',
					error: 'inlineEdit must be { provider, model, reasoningEffort? } or null',
				}
			}
			inlineEdit = next
		}
	}

	const path = statePath(env)
	try {
		mkdirSync(dirname(path), { recursive: true })
		writeFileSync(path, `${JSON.stringify({
			version: STATE_VERSION,
			tab,
			inlineEdit,
			updatedAt: new Date().toISOString(),
		}, null, 2)}\n`, { encoding: 'utf8' })
	} catch (error) {
		trace(`editor-ai state write failed: ${error?.message ?? error}`)
		return { ok: false, code: 'write-failed', error: String(error?.message ?? error) }
	}
	return { ok: true, tab, inlineEdit }
}

/** Snapshot for GET / settings panel. */
export function getEditorAiPolicy(env = process.env) {
	const state = readEditorAiState(env)
	return {
		tab: state.tab,
		inlineEdit: state.inlineEdit,
		kinds: [...EDITOR_AI_KINDS],
	}
}
