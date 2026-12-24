#!/usr/bin/env node
/**
 * H19=B — inbox state-machine matrix (the P0 root-cause gate).
 *
 * jobs Map is the single source of truth; every job is exactly one of
 * queued → taken → settled. One queue-level scan timer (no per-job
 * noTakerTimer); deliverNext(poller) is the one delivery path; settle() is the
 * one settlement path.
 *
 * Covers: sync take / pending poller take / complete after take / timeout
 * after take / abort / dispose / multiple tasks / long-poll re-arm / maxPending
 * + the P0 scenario: ask → ~100 ms take → >2 s complete must SUCCEED.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { createInbox } = await import('../src/kernel/capability/inbox.ts')
const source = readFileSync(join(here, '../src/kernel/capability/inbox.ts'), 'utf8')

// ---- 1. structural root fix (not a take() clearTimeout patch) ----------
assert.match(source, /const jobs = new Map/, 'jobs Map is the single source of truth')
assert.doesNotMatch(source, /noTakerTimer/, 'per-job noTakerTimer is gone')
assert.match(source, /noTakerDeadline/, 'queued job carries noTakerDeadline')
assert.match(source, /function deliverNext\(/, 'take/wakePoller are merged into deliverNext(poller)')
assert.match(source, /function settle\(/, 'settle() is the one settlement path')
assert.match(source, /noTakerScanTimer/, 'one queue-level scan timer for the whole inbox')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function main() {
	// ---- matrix A: sync take (queued -> taken) -------------------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 20 })
		const ask = inbox.ask('ide.a', { n: 1 })
		const job = await inbox.take(100)
		assert.ok(job, 'sync take gets the queued job')
		assert.equal(job.capability, 'ide.a')
		assert.deepEqual(job.args, { n: 1 })
		assert.equal(inbox.snapshot().pending, 0, 'taken job left the queue')
		assert.equal(inbox.complete({ id: job.id, ok: true, value: 7 }).ok, true)
		assert.equal(await ask, 7)
		inbox.dispose()
	}

	// ---- matrix B: pending poller take (take before ask) ----------------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 500, noTakerGraceMs: 20 })
		const pending = inbox.take(500)
		const ask = inbox.ask('ide.b', { x: 2 })
		const job = await pending
		assert.ok(job, 'pending poller receives the ask')
		inbox.complete({ id: job.id, ok: true, value: 'ok' })
		assert.equal(await ask, 'ok')
		inbox.dispose()
	}

	// ---- matrix C: complete after take (taken -> settled) ----------------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 20 })
		const ask = inbox.ask('ide.c', {})
		const job = await inbox.take(50)
		await sleep(20)
		const out = inbox.complete({ id: job.id, ok: true, value: 'done' })
		assert.equal(out.ok, true)
		assert.equal(await ask, 'done')
		assert.equal(inbox.complete({ id: job.id, ok: true }).ok, false, 'double complete is unknown or expired')
		inbox.dispose()
	}

	// ---- matrix D: timeout after take (Ask timeout covers the job) ------
	{
		const inbox = createInbox({ askTimeoutMs: 60, pollTimeoutMs: 50, noTakerGraceMs: 20 })
		await inbox.take(5) // recent taker keeps fast-fail away
		const ask = inbox.ask('ide.d', {}, { timeoutMs: 60 })
		const job = await inbox.take(50)
		assert.ok(job)
		await assert.rejects(ask, /did not answer ide\.d within 60ms/)
		assert.equal(inbox.complete({ id: job.id, ok: true }).ok, false, 'expired job id after timeout')
		assert.equal(inbox.snapshot().pending, 0)
		inbox.dispose()
	}

	// ---- matrix E: abort (queued -> settled) ------------------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 20 })
		const ac = new AbortController()
		const ask = inbox.ask('ide.e', {}, { signal: ac.signal })
		ac.abort()
		await assert.rejects(ask, /cancelled/)
		assert.equal(inbox.snapshot().pending, 0)
		inbox.dispose()
	}

	// ---- matrix F: dispose settles all remaining -------------------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 20 })
		const ask = inbox.ask('ide.f', {})
		inbox.dispose()
		await assert.rejects(ask, /disposed/)
		assert.equal(inbox.snapshot().pending, 0)
		assert.equal(inbox.snapshot().waiters, 0)
		assert.equal(inbox.snapshot().pollers, 0)
	}

	// ---- matrix G: multiple tasks FIFO; one queue; no cross-talk ----------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 50, noTakerGraceMs: 20 })
		const a1 = inbox.ask('ide.g1', { i: 1 })
		const a2 = inbox.ask('ide.g2', { i: 2 })
		const j1 = await inbox.take(100)
		const j2 = await inbox.take(100)
		assert.equal(j1.capability, 'ide.g1', 'FIFO first')
		assert.equal(j2.capability, 'ide.g2', 'FIFO second')
		inbox.complete({ id: j2.id, ok: true, value: 2 })
		inbox.complete({ id: j1.id, ok: true, value: 1 })
		assert.deepEqual(await Promise.all([a1, a2]), [1, 2])
		inbox.dispose()
	}

	// ---- matrix H: long-poll re-arm (take ends null, then take again) ----
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, pollTimeoutMs: 30, noTakerGraceMs: 100 })
		const first = await inbox.take(30)
		assert.equal(first, null, 'empty long-poll returns null')
		const ask = inbox.ask('ide.h', {})
		const job = await inbox.take(100)
		assert.ok(job, 're-armed poller takes the ask')
		inbox.complete({ id: job.id, ok: true, value: 'rearmed' })
		assert.equal(await ask, 'rearmed')
		inbox.dispose()
	}

	// ---- matrix I: maxPending cap ---------------------------------
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, noTakerGraceMs: 5_000, maxPending: 2 })
		const p1 = inbox.ask('ide.i', {})
		const p2 = inbox.ask('ide.i', {})
		await assert.rejects(inbox.ask('ide.i', {}), /inbox queue is full \(2\/2\)/)
		assert.equal(inbox.snapshot().pending, 2)
		inbox.dispose()
		await Promise.allSettled([p1, p2])
	}

	// ---- matrix J: P0 regression — ask → ~100 ms take → >2 s complete -----
	{
		const inbox = createInbox({ askTimeoutMs: 30_000, pollTimeoutMs: 25_000, noTakerGraceMs: 2_000 })
		// 先制造「刚有一轮 long-poll 超时返回」的 re-arm 空窗状态。
		await inbox.take(5)
		await sleep(120)
		const ask = inbox.ask('ide.context', { p0: true })
		await sleep(100)
		const job = await inbox.take(100)
		assert.ok(job, 'P0: the job is taken within the grace window')
		await sleep(2_300) // > noTakerGraceMs (2 s): the old per-job noTakerTimer would have killed it
		const completed = inbox.complete({ id: job.id, ok: true, value: 'p0-fixed' })
		assert.equal(completed.ok, true, 'P0: complete after 2.3s is still accepted')
		assert.equal(await ask, 'p0-fixed', 'P0: the ask resolves successfully instead of a false no-peer failure')
		inbox.dispose()
	}

	// ---- matrix K: the queue-level scan still no-taker settles queued jobs
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, noTakerGraceMs: 25, pollTimeoutMs: 50 })
		const startedAt = Date.now()
		await assert.rejects(inbox.ask('ide.k', {}), /no editor peer is polling/)
		assert.ok(Date.now() - startedAt < 1000, 'no-taker queued job settles on the queue scan')
		assert.equal(inbox.snapshot().pending, 0)
		inbox.dispose()
	}


	// ---- AO-17 P2 batch 33: complete({code,retryable}) → DshIdeError classification (plan 33 §8.4)
	{
		const inbox = createInbox({ askTimeoutMs: 5_000, noTakerGraceMs: 25, pollTimeoutMs: 50 })
		const ask1 = inbox.ask('ide.openFile', {})
		const job1 = await inbox.take(100)
		assert.equal(inbox.complete({ id: job1.id, ok: false, error: 'no-language-service: no language server for a.py', code: 'no-language-service', retryable: false }).ok, true)
		await assert.rejects(ask1, (error) => error.code === 'inbox.remote-error' && error.retryable === false && error.failureClass === 'no-language-service')
		const ask2 = inbox.ask('ide.openFile', {})
		const job2 = await inbox.take(100)
		assert.equal(inbox.complete({ id: job2.id, ok: false, error: 'window-closing: window win:1 closed before answering ide.openFile', code: 'window-closing', retryable: true }).ok, true)
		await assert.rejects(ask2, (error) => error.code === 'inbox.remote-error' && error.retryable === true && error.failureClass === 'window-closing')
		const ask3 = inbox.ask('ide.openFile', {})
		const job3 = await inbox.take(100)
		assert.equal(inbox.complete({ id: job3.id, ok: false, error: 'legacy failure without classification' }).ok, true)
		await assert.rejects(ask3, (error) => error.code === 'inbox.remote-error' && error.retryable === false && error.failureClass === undefined, 'absent classification fails closed (not retryable, no class)')
		const ask4 = inbox.ask('ide.openFile', {})
		const job4 = await inbox.take(100)
		assert.equal(inbox.complete({ id: job4.id, ok: false, error: 'x', retryable: 'yes', code: '' }).ok, true)
		await assert.rejects(ask4, (error) => error.retryable === false && error.failureClass === undefined, 'non-boolean retryable / empty code are ignored')
		inbox.dispose()
		console.log('OK ao17-p2 batch33 inbox error classification: complete({code,retryable}) reaches the asker as DshIdeError.retryable/failureClass; absent/invalid fields fail closed')
	}
	console.log('OK inbox state machine: matrix queued→taken→settled + P0 ask→100ms take→>2s complete SUCCESS')
}

main().catch((error) => {
	console.error(error)
	process.exitCode = 1
})
