#!/usr/bin/env node
/**
 * Reverse characterization for the retired diagnostics spill path (W4-FIX-INBOX T1).
 *
 * After IDE-DEF-34 made auto-context hooks fire-and-forget, the same-turn
 * diagnostics spill/notice code has no call site. This probe pins the current
 * architecture: there must be no spill/notice path left in auto-context, and a
 * successful write must return the next hook's decision untouched.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { installIdeAutoContext } from '../src/adapters/dsh-channel/auto-context.ts'

const source = await readFile(new URL('../src/adapters/dsh-channel/auto-context.ts', import.meta.url), 'utf8')

for (const symbol of [
	'appendToolNotice',
	'formatDiagnosticsBlock',
	'maybeSpillDiagnostics',
	'safeFilePart',
	'DIAG_SPILL_CHARS',
]) {
	assert.doesNotMatch(source, new RegExp(`\\b${symbol}\\b`), `auto-context must not define/reference ${symbol}`)
}

const injectedByDep = new Map()
const ctx = {
	effect(factory) { return factory() },
	inject(deps, callback) { injectedByDep.set(deps.join(','), callback) },
}

const askCalls = []
const inbox = {
	async ask(capability, args, exec) {
		askCalls.push({ capability, args, exec })
		if (capability === 'ide.context') return null
		return null
	},
	subscribePresence: () => () => {},
	subscribeNotify: () => () => {},
}

const hooks = []
const makeScope = () => ({
	systemPrompt: { context: () => () => {} },
	on(event, listener) {
		const entry = { event, listener }
		hooks.push(entry)
		return () => {
			const index = hooks.indexOf(entry)
			if (index >= 0) hooks.splice(index, -1)
		}
	},
	effect(factory) { return factory() },
})

const dispose = installIdeAutoContext(ctx, inbox, () => {})
const promptCallback = injectedByDep.get('systemPrompt')
const toolsCallback = injectedByDep.get('tools')
assert.equal(typeof promptCallback, 'function', 'auto-context must inject systemPrompt')
assert.equal(typeof toolsCallback, 'function', 'auto-context must inject tools')
promptCallback(makeScope())
toolsCallback(makeScope())

const postHook = hooks.find((row) => row.event === 'tools/post-execute')
assert.ok(postHook, 'tools/post-execute hook must be registered')
const nextDecision = { kind: 'accept', content: [{ type: 'text', text: 'next-layer' }] }
const decision = await postHook.listener(
	{ name: 'write', arguments: { path: 'a.ts' } },
	{ content: [] },
	async () => nextDecision,
)

assert.equal(decision, nextDecision, 'accepted write must pass the next decision through unchanged')
assert.ok(!askCalls.some(({ capability }) => capability === 'ide.diagnostics' || capability === 'ide.format'),
	'post-execute must not synchronously ask for format/diagnostics')
dispose()
console.log('OK spill removed: no diagnostics spill/notice path; accepted write returns next-layer decision unchanged')
