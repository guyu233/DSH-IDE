#!/usr/bin/env node
/**
 * Reverse-inbox queue: ask / take / complete / timeout / cancel / dispose.
 */
import assert from 'node:assert/strict'
import { createInbox } from '../src/kernel/capability/inbox.ts'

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

	// Abort listeners are an external resource: both failure paths must remove
	// the listener they added, or every timeout leaks one on the tool exec signal.
	function trackedSignal() {
		const counts = { added: 0, removed: 0 }
		return {
			counts,
			signal: {
				aborted: false,
				addEventListener() { counts.added += 1 },
				removeEventListener() { counts.removed += 1 },
			},
		}
	}

	{
		const inbox = createInbox({ askTimeoutMs: 40, pollTimeoutMs: 50 })
		await inbox.take(5) // a recent taker suppresses the no-taker fast-fail path
		const tracked = trackedSignal()
		await assert.rejects(
			inbox.ask('ide.context', {}, { signal: tracked.signal, timeoutMs: 40 }),
			/did not answer/,
		)
		assert.deepEqual(tracked.counts, { added: 1, removed: 1 }, 'ask timeout must remove its abort listener')
		inbox.dispose()
	}

	{
		const inbox = createInbox({ askTimeoutMs: 500, noTakerGraceMs: 5 })
		const tracked = trackedSignal()
		await assert.rejects(
			inbox.ask('ide.context', {}, { signal: tracked.signal, timeoutMs: 500 }),
			/no editor peer is polling/,
		)
		assert.deepEqual(tracked.counts, { added: 1, removed: 1 }, 'no-taker fast-fail must remove its abort listener')
		inbox.dispose()
	}

	// Ask fast-fail: presence may stay true across a long-poll re-arm gap, but an
	// ask must not wait 20 s for a photo of an IDE that already quit. After the
	// short ask grace, it fails fast.
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, noTakerGraceMs: 10 })
		const recent = await inbox.take(5)
		assert.equal(recent, null)
		const presence = []
		inbox.subscribePresence((live) => presence.push(live))
		assert.deepEqual(presence, [true], 'a recent take keeps IDE presence true during the re-arm gap')
		await new Promise((resolve) => setTimeout(resolve, 40))
		const startedAt = Date.now()
		await assert.rejects(
			inbox.ask('ide.context', {}, { timeoutMs: 5_000 }),
			/no editor peer is polling/,
		)
		const elapsed = Date.now() - startedAt
		assert.ok(elapsed < 1_000, `closed IDE must fail fast, took ${elapsed}ms`)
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
