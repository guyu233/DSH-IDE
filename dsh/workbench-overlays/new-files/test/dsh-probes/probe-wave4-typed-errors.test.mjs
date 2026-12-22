#!/usr/bin/env node
/**
 * Wave-4 runtime probe: execute the real Workbench `DshEditorAiService` source
 * (esbuild + Node ESM) against a fake C4 bridge to pin the typed-error contract
 * (IDE-DEF-27/30):
 *   - no bridge → `bridge-unavailable`
 *   - bridge Error with `code` → re-wrapped as DshEditorAiError with same code
 *   - bridge Error without code → `complete-failed`
 *   - CancellationToken cancellation → AbortSignal passed to bridge + `cancelled`
 *   - hasBridge() is shape-only (does not claim llm readiness)
 *   - extractCodeFence prefers the requested language
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..', '..')
const require = createRequire(join(repo, 'package.json'))
const esbuild = require('esbuild')

const dir = mkdtempSync(join(tmpdir(), 'dsh-w4-editor-ai-'))
try {
	const result = await esbuild.build({
		entryPoints: [join(repo, 'packages/workbench/src/vs/workbench/services/dshEditorAi/browser/dshEditorAiService.ts')],
		bundle: true,
		platform: 'neutral',
		format: 'esm',
		write: false,
		logLevel: 'silent',
	})
	const file = join(dir, 'service.mjs')
	writeFileSync(file, result.outputFiles[0].text)
	const mod = await import(pathToFileURL(file).href)
	const svc = new mod.DshEditorAiService()
	const isTyped = (e, code) => e instanceof Error && e.name === 'DshEditorAiError' && e.code === code

	// 1. No bridge
	delete globalThis.__DSH_IDE__
	assert.equal(svc.hasBridge(), false, 'hasBridge false without __DSH_IDE__')
	await assert.rejects(() => svc.complete({ user: 'x' }), (e) => isTyped(e, 'bridge-unavailable'))

	// 2. Bridge present: hasBridge is shape-only
	const calls = []
	globalThis.__DSH_IDE__ = {
		focus() {},
		complete(req) {
			calls.push(req)
			return Promise.resolve({ text: 'ok', model: { provider: 'p', model: 'm', source: 'settings' } })
		},
	}
	assert.equal(svc.hasBridge(), true, 'hasBridge true when complete exists')
	assert.equal(svc.hasBridge(), true, 'hasBridge does not inspect ctx.llm')
	const ok = await svc.complete({ user: 'hello', kind: 'inlineEdit', maxTokens: 5 })
	assert.equal(ok.text, 'ok')
	assert.equal(calls[0].kind, 'inlineEdit', 'kind forwarded')
	assert.equal(calls[0].maxTokens, 5, 'maxTokens forwarded')

	// 3. Typed bridge errors are preserved
	for (const code of ['llm-unavailable', 'no-model', 'empty-prompt', 'stream-error', 'aborted', 'slots-unavailable']) {
		globalThis.__DSH_IDE__ = {
			focus() {},
			complete() {
				const error = new Error('bridge says ' + code)
				error.code = code
				return Promise.reject(error)
			},
		}
		await assert.rejects(() => svc.complete({ user: 'x' }), (e) => isTyped(e, code), `code ${code} preserved`)
	}

	// 4. Un-coded bridge failure → complete-failed
	globalThis.__DSH_IDE__ = { focus() {}, complete: () => Promise.reject(new Error('boom')) }
	await assert.rejects(() => svc.complete({ user: 'x' }), (e) => isTyped(e, 'complete-failed'))

	// 5. Cancellation: pre-aborted token never calls bridge; in-flight abort reaches signal
	let seenSignal
	globalThis.__DSH_IDE__ = {
		focus() {},
		complete(req) {
			seenSignal = req.signal
			return new Promise((_resolve, reject) => {
				req.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { code: 'aborted' })))
			})
		},
	}
	const listeners = []
	const token = {
		isCancellationRequested: false,
		onCancellationRequested(listener) {
			listeners.push(listener)
			return { dispose() {} }
		},
	}
	const pending = svc.complete({ user: 'x', token })
	await Promise.resolve()
	assert.ok(seenSignal instanceof AbortSignal, 'CancellationToken is bridged to an AbortSignal')
	assert.equal(seenSignal.aborted, false, 'signal starts un-aborted')
	token.isCancellationRequested = true
	for (const l of listeners) l()
	await assert.rejects(() => pending, (e) => isTyped(e, 'aborted'), 'aborted in-flight maps to aborted code')

	// 6. Pre-cancelled token short-circuits as `cancelled`
	let called = false
	globalThis.__DSH_IDE__ = { focus() {}, complete() { called = true; return Promise.resolve({ text: '', model: {} }) } }
	await assert.rejects(() => svc.complete({ user: 'x', token: { isCancellationRequested: true, onCancellationRequested() { return { dispose() {} } } } }),
		(e) => isTyped(e, 'cancelled'))
	assert.equal(called, false, 'pre-cancelled request never hits the bridge')

	// 7. extractCodeFence prefers the requested language
	assert.equal(svc.extractCodeFence('```js\nconst a = 1\n```\n```ts\nconst b: number = 2\n```', 'ts'), 'const b: number = 2')
	assert.equal(svc.extractCodeFence('plain text'), 'plain text')

	// 8. Workbench UI sources branch on typed code, not message text
	const tab = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/ai/dshInlineCompletions.contribution.ts'), 'utf8')
	assert.match(tab, /editorAiErrorCode\(error\)/, 'Tab classifies by typed code')
	const fix = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshSessionAi.ts'), 'utf8')
	assert.match(fix, /DshEditorAiError|editorAiErrorCode|instanceof Error/, 'Fix surfaces error message')
	const host = readFileSync(join(repo, 'packages/host/catalog/src/40-composer.ts'), 'utf8')
	assert.match(host, /error\.code = code/, 'Host attaches code property to the thrown Error')

	console.log('OK wave4 typed errors: bridge-unavailable/complete-failed/cancelled/aborted preserved; cancellation bridged to AbortSignal; hasBridge shape-only; code fence extraction')
} finally {
	delete globalThis.__DSH_IDE__
	rmSync(dir, { recursive: true, force: true })
}
