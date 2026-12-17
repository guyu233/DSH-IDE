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
const { groupCounts, registerIdeTools } = await import(pathToFileURL(join(root, 'src', 'adapters', 'dsh-channel', 'agent-tools.ts')).href)

// ---- WI-037 / WI-044: XY classification via the probe seam ---------------
// Priority is the task-book order: Conflict(U) > ?? > R > C > D > A > M/T > Other.
// `!!` is deliberately NOT its own group: `git status --porcelain=v1` never emits
// it without `--ignored`, and no contract defines an "Ignored" bucket, so it
// falls through to Other (see _probe/w4-r7-xy-matrix.mjs).
for (const [porcelain, label] of [
	// -- conflict: any side U, plus the six unmerged exact pairs
	['DD app.ts', 'Conflict'],
	['UU app.ts', 'Conflict'],
	['AA app.ts', 'Conflict'],
	['AU app.ts', 'Conflict'],
	['UA app.ts', 'Conflict'],
	['DU app.ts', 'Conflict'],
	['UD app.ts', 'Conflict'],
	[' U app.ts', 'Conflict'],
	// -- untracked / ignored
	['?? scratch.ts', 'Untracked'],
	['!! ignored.ts', 'Other'],
	// -- renamed beats copied/deletion/addition/modification
	['R  old.ts -> new.ts', 'Renamed'],
	['RM old.ts -> new.ts', 'Renamed'],
	[' R old.ts -> new.ts', 'Renamed'],
	['CC app.ts', 'Copied'],
	['C  copied.ts', 'Copied'],
	// -- deletion beats addition/modification
	[' D removed.ts', 'Deletion'],
	['D  removed.ts', 'Deletion'],
	['MD app.ts', 'Deletion'],
	['AD app.ts', 'Deletion'],
	['DA app.ts', 'Deletion'],
	// -- addition
	['A  added.ts', 'Addition'],
	['AM app.ts', 'Addition'],
	// -- modification (M or T on either side)
	[' M app.ts', 'Modification'],
	['M  app.ts', 'Modification'],
	['MM app.ts', 'Modification'],
	['TT app.ts', 'Modification'],
	[' T app.ts', 'Modification'],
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

const badType = await scmStatus.execute({ path: 123 }, {})
assert.equal(badType.available, false, 'non-string path fails closed')
assert.match(badType.reason, /path must be a string/, 'non-string path diagnostic')

// WI-047: every wrong-typed path must return, never escape as ERR_INVALID_ARG_TYPE.
for (const bad of [{ path: {} }, { path: [] }, { path: true }, { path: 0 }]) {
	const startedBad = performance.now()
	const result = await scmStatus.execute(bad, {})
	const elapsedBad = performance.now() - startedBad
	assert.equal(result.available, false, `path ${JSON.stringify(bad.path)} fails closed`)
	assert.match(result.reason, /path must be a string/, `path ${JSON.stringify(bad.path)} diagnostic`)
	assert.ok(elapsedBad < 50, `path ${JSON.stringify(bad.path)} must not spawn git (<50 ms, got ${elapsedBad.toFixed(1)} ms)`)
}

// Absent / null / empty / whitespace-only path means "use cwd" and must not throw.
for (const benign of [{}, { path: null }, { path: '' }, { path: '   ' }]) {
	assert.doesNotThrow(
		() => { void scmStatus.execute(benign, {}) },
		`path ${JSON.stringify(benign.path)} must not throw`,
	)
}

dispose()
assert.equal(registered.length, 0, 'disposer withdraws scm_status')

console.log(`OK scm status: XY classification 26/26; missing cwd ${elapsed.toFixed(1)}ms without spawn; 5 wrong-typed paths closed`)
