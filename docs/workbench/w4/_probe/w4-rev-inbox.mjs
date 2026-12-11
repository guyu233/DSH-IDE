// W4-REV probes 1-5: inbox timer/cycle/presence/isolation/dispose races.
// Read-only to plugin sources; DSH_HOME must point to an isolated temp dir.
import assert from 'node:assert/strict'
const plugin = new URL('file:///D:/DSH-IDE/dsh-ide-plugin/')
const { createInbox } = await import(new URL('agent/inbox.mjs', plugin).href)

const activeTimeouts = () => (process._getActiveHandles?.() ?? [])
	.filter((h) => h?.constructor?.name === 'Timeout').length
const rawActiveHandles = () => (process._getActiveHandles?.() ?? [])
	.map((h) => h?.constructor?.name ?? typeof h)
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function check(code, fn) {
	return Promise.resolve()
		.then(fn)
		.then(() => console.log(`${code} PASS`), (error) => {
			console.log(`${code} FAIL ${error?.message ?? error}`)
			process.exitCode = 1
		})
}

await check('C1', async () => {
	const inbox = createInbox({ noTakerGraceMs: 30_000, askTimeoutMs: 30_000 })
	const ask = inbox.ask('ide.context', {}).then(
		() => 'resolved',
		(error) => `rejected:${error.message}`,
	)
	// Node's internal Timeout objects are not all exposed via _getActiveHandles().
	// Correctness is proven by full draining of pending/waiters/pollers + the
	// subprocess natural-exit probe in w4-rev-exit.mjs.
	const stateBeforeDispose = inbox.snapshot()
	assert.equal(stateBeforeDispose.pending, 1)
	assert.equal(stateBeforeDispose.waiters, 1)
	inbox.dispose()
	assert.deepEqual(inbox.snapshot(), { pending: 0, waiters: 0, pollers: 0, disposed: true, live: false })
	const result = await ask
	assert.equal(result, 'rejected:dsh-ide inbox disposed')
	assert.equal(activeTimeouts(), 0, `timers after dispose=${activeTimeouts()}`)
	console.log(`C1.DATA beforeDispose=${JSON.stringify(stateBeforeDispose)} afterDispose=${JSON.stringify(inbox.snapshot())} ask=${result} TimeoutHandles=${activeTimeouts()}`)
})

await check('C2', async () => {
	const seen = []
	for (let i = 0; i < 2; i += 1) {
		const inbox = createInbox()
		let presenceCalls = 0
		const stopPresence = inbox.subscribePresence(() => { presenceCalls += 1 })
		assert.equal(presenceCalls, 1, 'subscribe delivers initial state')
		inbox.dispose()
		const afterFirst = inbox.snapshot()
		assert.deepEqual(afterFirst, { pending: 0, waiters: 0, pollers: 0, disposed: true, live: false })
		inbox.notify({ kind: 'ide.context.dirty' })
		assert.equal(activeTimeouts(), 0, `timers after cycle ${i}=${activeTimeouts()}`)
		stopPresence()
		seen.push({ cycle: i + 1, presenceCalls, snapshot: afterFirst })
	}
	assert.equal(seen.length, 2)
	console.log(`C2.DATA ${JSON.stringify(seen)} timers=${activeTimeouts()}`)
})

await check('C3', async () => {
	const inbox = createInbox()
	let presenceCalls = 0
	let notifyCalls = 0
	const stopPresence = inbox.subscribePresence(() => { presenceCalls += 1 })
	const stopNotify = inbox.subscribeNotify(() => { notifyCalls += 1 })
	assert.equal(presenceCalls, 1)
	inbox.notify({ kind: 'ide.context.dirty' })
	assert.equal(notifyCalls, 1)
	stopPresence()
	stopNotify()
	await inbox.take(1)
	inbox.notify({ kind: 'ide.context.dirty' })
	await delay(10)
	assert.equal(presenceCalls, 1, `presence fired after disposer: ${presenceCalls}`)
	assert.equal(notifyCalls, 1, `notify fired after disposer: ${notifyCalls}`)
	inbox.dispose()
	console.log(`C3.DATA presenceCalls=${presenceCalls} notifyCalls=${notifyCalls} (no internal listener-count API)`)
})

await check('C4', async () => {
	const a = createInbox()
	const b = createInbox()
	const askA = a.ask('check-isolation', { marker: 'A-only' })
	const jobB = await b.take(50)
	assert.equal(jobB, null, 'B must not receive A job')
	const jobA = await a.take(50)
	assert.ok(jobA, 'A must receive own job')
	assert.equal(jobA.capability, 'check-isolation')
	assert.deepEqual(jobA.args, { marker: 'A-only' })
	a.complete({ id: jobA.id, ok: true, value: 'A-done' })
	assert.equal(await askA, 'A-done')
	a.dispose()
	b.dispose()
	console.log('C4.DATA b.take=null; a.take=1 job; args=marker:A-only; complete=A-done')
})

await check('C5', async () => {
	const unhandledRejections = []
	const onUnhandled = (reason) => { unhandledRejections.push(String(reason?.message ?? reason)) }
	process.on('unhandledRejection', onUnhandled)
	try {
		const inbox = createInbox({ noTakerGraceMs: 30_000, askTimeoutMs: 30_000 })
		const ask = inbox.ask('race', {})
		inbox.dispose()
		inbox.dispose()
		await ask.then(() => 'resolved', (error) => `rejected:${error.message}`)
		await delay(20)
		assert.equal(unhandledRejections.length, 0, `unhandledRejections=${JSON.stringify(unhandledRejections)}`)
		console.log(`C5.DATA doubleDispose=no-throw; unhandledRejections=${unhandledRejections.length}`)
	} finally {
		process.off('unhandledRejection', onUnhandled)
	}
})

console.log('INBOX_PROBES_DONE')
