// W4-REV item 3: behavioral presence/notify disposal through real plugin code.
// Runs attachAgent + installIdeAutoContext inside a fake Cordis scope and checks
// that each subscriber disposer is invoked on scope/outer dispose.
import assert from 'node:assert/strict'
const plugin = new URL('file:///D:/DSH-IDE/dsh-ide-plugin/')
const { attachAgent } = await import(new URL('agent/attach.mjs', plugin).href)
const { installIdeAutoContext } = await import(new URL('agent/auto-context.mjs', plugin).href)

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function makeScope(services = {}) {
	const disposers = []
	const scope = {
		disposers,
		effect(factory) {
			const dispose = factory()
			if (typeof dispose === 'function') disposers.push(dispose)
			return dispose
		},
		on() {
			return () => {}
		},
		get(name) {
			return services[name]
		},
		dispose() {
			for (const dispose of disposers.splice(0).reverse()) dispose()
		},
	}
	scope.scope = scope
	return scope
}

function check(code, fn) {
	return Promise.resolve()
		.then(fn)
		.then(() => console.log(`${code} PASS`), (error) => {
			console.log(`${code} FAIL ${error?.message ?? error}`)
			process.exitCode = 1
		})
}

await check('C3A', async () => {
	const tracked = []
	const inbox = {
		ask: async () => null,
		subscribePresence(listener) {
			const record = { kind: 'presence', listener, stopped: false, calls: 0 }
			tracked.push(record)
			listener(false)
			return () => {
				if (!record.stopped) {
					record.stopped = true
					record.calls += 1
				}
			}
		},
	}
	const outer = makeScope()
	const inner = makeScope({ tools: { register() { return () => {} } } })
	outer.inject = (deps, callback) => callback(inner)
	attachAgent(outer, inbox)
	assert.equal(tracked.length, 1, 'attachAgent subscribes presence exactly once')
	for (const dispose of outer.disposers.splice(0).reverse()) dispose()
	await wait(10)
	tracked[0].listener(true)
	assert.equal(tracked[0].stopped, true, 'attach disposer must call stopPresence')
	assert.equal(tracked[0].calls, 1)
	console.log(`C3A.DATA presenceSubscribers=${tracked.length} disposerCalls=${tracked[0].calls}`)
})

await check('C3B', async () => {
	const tracked = []
	const inbox = {
		ask: async () => ({ activeFile: '', openEditors: [] }),
		subscribePresence(listener) {
			const record = { kind: 'presence', listener, stopped: false, calls: 0 }
			tracked.push(record)
			listener(false)
			return () => {
				if (!record.stopped) {
					record.stopped = true
					record.calls += 1
				}
			}
		},
		subscribeNotify(listener) {
			const record = { kind: 'notify', listener, stopped: false, calls: 0 }
			tracked.push(record)
			return () => {
				if (!record.stopped) {
					record.stopped = true
					record.calls += 1
				}
			}
		},
	}
	const ctx = makeScope()
	const systemPromptScope = makeScope()
	const toolsScope = makeScope()
	ctx.inject = (deps, callback) => {
		if (deps.includes('systemPrompt')) callback(systemPromptScope)
		if (deps.includes('tools')) callback(toolsScope)
	}
	const disposeAuto = installIdeAutoContext(ctx, inbox, () => {})
	assert.equal(tracked.length, 2, 'auto-context subscribes presence+notify')
	disposeAuto()
	for (const record of tracked) {
		assert.equal(record.stopped, true, `${record.kind} disposer must be called`)
		assert.equal(record.calls, 1, `${record.kind} disposer exactly once`)
	}
	console.log(`C3B.DATA subscribers=${tracked.map((r) => r.kind).join(',')} calls=${tracked.map((r) => r.calls).join(',')}`)
})

console.log('PRESENCE_PROBES_DONE')
