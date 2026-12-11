#!/usr/bin/env node
/**
 * WI-037 / WI-039: scm_status HOST-TOOL contract.
 *
 * Pins porcelain v1 two-column XY classification and the cwd pre-flight
 * contract (no spawn when path is missing or not a directory).
 */
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { groupCounts, registerIdeTools } = await import(pathToFileURL(join(root, 'agent', 'tools.js')).href)

// ---- WI-037: XY classification via the probe seam ------------------------
for (const [porcelain, label] of [
	['DD app.ts', 'Conflict'],
	['UU app.ts', 'Conflict'],
	['R  old.ts -> new.ts', 'Renamed'],
	['?? scratch.ts', 'Untracked'],
	[' M app.ts', 'Modification'],
	['A  added.ts', 'Addition'],
	[' D removed.ts', 'Deletion'],
]) {
	const groups = groupCounts(porcelain)
	assert.deepEqual(groups, [{ label, count: 1 }], `XY ${JSON.stringify(porcelain)} → ${label}`)
}
assert.deepEqual(groupCounts('DD a\nUU b'), [{ label: 'Conflict', count: 2 }], 'conflict variants aggregate')
assert.deepEqual(groupCounts(''), [], 'empty porcelain yields no groups')

// ---- WI-039: tool execute contract ---------------------------------------
const registered = []
const api = { defineTool: (definition) => definition }
const tools = {
	register(definition) {
		registered.push(definition)
		return () => {
			const i = registered.indexOf(definition)
			if (i >= 0) registered.splice(i, 1)
		}
	},
}
const dispose = registerIdeTools(tools, null, api)
assert.equal(registered.length, 1, 'exactly one HOST-TOOL registered')
const scmStatus = registered[0]
assert.equal(scmStatus.name, 'scm_status')

const missing = join(root, '__no_such_repository_for_probe__', 'nested')
const started = performance.now()
const failed = await scmStatus.execute({ path: missing }, {})
const elapsed = performance.now() - started
assert.equal(failed.available, false, 'missing cwd fails fast')
assert.match(failed.reason, /cwd is not an existing directory/, 'cwd diagnostic names the precondition')
assert.ok(elapsed < 50, `missing cwd must not spawn git (<50 ms, got ${elapsed.toFixed(1)} ms)`)

dispose()
assert.equal(registered.length, 0, 'disposer withdraws scm_status')

console.log(`OK scm status: XY classification 7/7; missing cwd ${elapsed.toFixed(1)}ms without spawn`)
