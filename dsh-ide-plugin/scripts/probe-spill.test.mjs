#!/usr/bin/env node
/**
 * Behavior characterization for the diagnostics spill path (F8).
 *
 * `maybeSpillDiagnostics` is module-private, so drive it through the public
 * `installIdeAutoContext` path: push IDE presence live, make `ide.diagnostics`
 * return a report, and run the `tools/post-execute` hook for an accepted
 * `write`. The tool inject scope is the `ctx` that `maybeSpillDiagnostics`
 * queries via `ctx.get('spillStore')`.
 *
 * Pins: large (>6000 char) diagnostics go through spillStore.saveText and the
 * notice carries locator + retrievalHint; a missing store degrades to inline
 * "truncated"; a short report never touches the store.
 */
import assert from 'node:assert/strict'
import { installIdeAutoContext } from '../agent/auto-context.mjs'

/**
 * One isolated install + post-execute run.
 * @param {{ big: boolean, withStore: boolean }} opts
 */
async function runScenario({ big, withStore }) {
	const injectedByDep = new Map()
	const ctx = {
		effect(factory) {
			return factory()
		},
		inject(deps, callback) {
			injectedByDep.set(deps.join(','), callback)
		},
	}

	const saveCalls = []
	const store = withStore
		? {
			saveText: async (input) => {
				saveCalls.push(input)
				return { locator: '/spill/x.txt', bytes: input.content.length, retrievalHint: 'READ IT' }
			},
		}
		: undefined

	const longMessage = 'x'.repeat(220)
	const report = big
		? {
			items: Array.from({ length: 30 }, (_, i) => ({
				message: `E${i} ${longMessage}`,
				severity: 'error',
				startLine: i + 1,
				character: 1,
			})),
			count: 30,
			truncated: false,
		}
		: {
			items: [{ message: 'short warning', severity: 'warning', startLine: 1, character: 1 }],
			count: 1,
			truncated: false,
		}

	const inbox = {
		ask: async (capability) => {
			if (capability === 'ide.diagnostics') return report
			if (capability === 'ide.context') return null
			return null // ide.format: no error → no notice
		},
		subscribePresence: (listener) => {
			listener(true) // IDE live from the start
			return () => {}
		},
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
				if (index >= 0) hooks.splice(index, 1)
			}
		},
		effect(factory) {
			return factory()
		},
		get(name) {
			return name === 'spillStore' ? store : undefined
		},
	})

	installIdeAutoContext(ctx, inbox, () => {})

	const promptCallback = injectedByDep.get('systemPrompt')
	const toolsCallback = injectedByDep.get('tools')
	assert.equal(typeof promptCallback, 'function', 'auto-context must inject systemPrompt')
	assert.equal(typeof toolsCallback, 'function', 'auto-context must inject tools')
	promptCallback(makeScope())
	toolsCallback(makeScope())

	const postHook = hooks.find((row) => row.event === 'tools/post-execute')
	assert.ok(postHook, 'tools/post-execute hook must be registered')
	const decision = await postHook.listener(
		{ name: 'write', arguments: { path: 'a.ts' } },
		{ content: [] },
		async () => ({ kind: 'accept' }),
	)

	const notices = Array.isArray(decision?.content)
		? decision.content.filter((row) => row?.type === 'text').map((row) => row.text)
		: []
	const notice = notices.join('\n')
	return { saveCalls, notice }
}

// (a) + (b) — large report with a store spills once and surfaces locator + hint.
const spilled = await runScenario({ big: true, withStore: true })
assert.equal(
	spilled.saveCalls.length,
	1,
	'(a) large diagnostics must call spillStore.saveText exactly once',
)
assert.ok(
	spilled.saveCalls[0]?.content?.length > 6000,
	'(a) spilled content must exceed 6000 chars, got ' + (spilled.saveCalls[0]?.content?.length ?? 'n/a'),
)
assert.ok(
	spilled.notice.includes('/spill/x.txt'),
	'(b) notice must contain the spill locator /spill/x.txt, got: ' + spilled.notice,
)
assert.ok(
	spilled.notice.includes('READ IT'),
	'(b) notice must contain the retrieval hint READ IT, got: ' + spilled.notice,
)

// (c) — negative: no spillStore means no save and an inline "truncated" notice.
const degraded = await runScenario({ big: true, withStore: false })
assert.equal(
	degraded.saveCalls.length,
	0,
	'(c) missing spillStore must not call saveText',
)
assert.ok(
	degraded.notice.includes('truncated'),
	'(c) missing spillStore must produce a truncated inline notice, got: ' + degraded.notice,
)

// (d) — negative: a short report never spills even when a store is present.
const short = await runScenario({ big: false, withStore: true })
assert.equal(
	short.saveCalls.length,
	0,
	'(d) a report under 6000 chars must not call saveText',
)

console.log('OK spill: >6000-char diagnostics spill to spillStore (locator+hint); missing store degrades to truncated; short reports stay inline')
