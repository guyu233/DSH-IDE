#!/usr/bin/env node
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync as realWriteFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'

const results = []
const now = () => Number(performance.now().toFixed(3))
async function run(name, expected, fn) {
	const t0 = now()
	try {
		const actual = await fn()
		results.push({ case: name, expected, actual, verdict: '符合契约', ms: now() - t0 })
	} catch (error) {
		results.push({ case: name, expected, actual: `${error.name}: ${error.message}`, verdict: '违反契约', ms: now() - t0 })
	}
}

await run('IA-35 writeEditorAiState writeFileSync 抛错', '写盘失败时返回 {ok:false,code:"write-failed",...}', async () => {
	const root = mkdtempSync(join(tmpdir(), 'w4-ia-ia35-'))
	// Mock point: a real filesystem path with no write permission. Equivalent to
	// writeFileSync throwing after normalize/mkdir; no source file is modified.
	const env = { ...process.env, DSH_HOME: join(root, 'readonly') }
	realWriteFileSync(env.DSH_HOME, 'not a directory', 'utf8')
	const modUrl = pathToFileURL(join(process.cwd(), 'dsh-ide-plugin/peer/editor-ai-store.mjs')).href + '?ia35'
	const mod = await import(modUrl)
	const actual = mod.writeEditorAiState({ tab: { provider: 'p', model: 'm' } }, env)
	assert.equal(actual.ok, false)
	assert.equal(actual.code, 'write-failed')
	assert.ok(actual.error.length > 0)
	return JSON.stringify(actual)
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
