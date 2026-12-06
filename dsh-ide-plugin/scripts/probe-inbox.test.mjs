#!/usr/bin/env node
/**
 * Reverse-inbox queue: ask / take / complete / timeout / cancel / dispose.
 */
import assert from 'node:assert/strict'
import { createInbox } from '../agent/inbox.mjs'

async function main() {
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50 })
		const takePromise = inbox.take(200)
		const askPromise = inbox.ask('ide.selection', { n: 1 })
		const job = await takePromise
		assert.ok(job)
		assert.equal(job.capability, 'ide.selection')
		assert.deepEqual(job.args, { n: 1 })
		const completed = inbox.complete({ id: job.id, ok: true, value: { ok: true } })
		assert.equal(completed.ok, true)
		assert.deepEqual(await askPromise, { ok: true })
		inbox.dispose()
	}

	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50 })
		const askPromise = inbox.ask('ide.git', {})
		const job = await inbox.take(200)
		assert.ok(job)
		inbox.complete({ id: job.id, ok: false, error: 'no scm' })
		await assert.rejects(askPromise, /no scm/)
		inbox.dispose()
	}

	{
		const inbox = createInbox({ askTimeoutMs: 80, pollTimeoutMs: 50 })
		await assert.rejects(inbox.ask('ide.workspace', {}), /did not answer/)
		assert.equal(inbox.snapshot().pending, 0)
		assert.equal(inbox.snapshot().waiters, 0)
		inbox.dispose()
	}

	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50 })
		const empty = await inbox.take(30)
		assert.equal(empty, null)
		inbox.dispose()
	}

	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50 })
		const ac = new AbortController()
		const askPromise = inbox.ask('ide.openFile', { path: 'a.ts' }, { signal: ac.signal })
		ac.abort()
		await assert.rejects(askPromise, /cancelled/)
		assert.equal(inbox.snapshot().pending, 0)
		inbox.dispose()
	}

	{
		const inbox = createInbox()
		const askPromise = inbox.ask('ide.diagnostics', {})
		inbox.dispose()
		await assert.rejects(askPromise, /disposed/)
	}

	console.log('OK inbox ask/take/complete/timeout/cancel/dispose')
}

main().catch((error) => {
	console.error(error)
	process.exitCode = 1
})
