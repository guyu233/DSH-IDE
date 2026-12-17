#!/usr/bin/env node
/**
 * Lifecycle/contract regressions found by the documentation-driven audit.
 *
 * Each block encodes a documented contract that the current implementation
 * violates. They are characterization tests in the sense that they execute the
 * real modules with synthetic Cordis-shaped services; after the root fix they
 * stay as regression gates.
 *
 *   1. A webServer/connection flap (inject scope re-run) must NOT permanently
 *      dispose the Launch controller. LAYERS.md: "a webServer/connection flap
 *      re-runs this callback, and only an inject-scoped effect is disposed
 *      before the next session registration." A disposed controller returns
 *      "plugin is unloading" for every later launch.
 *   2. `/dsh-ide/launch` must reject a concurrent launch with 409 launch-busy.
 *      The gate currently runs before the body is parsed, so two simultaneous
 *      POSTs both reach `start`.
 *   3. Auto-context must be event/presence driven. The 4 s heartbeat is an
 *      unbounded `setInterval` even while no IDE polls, which violates the
 *      quality program's "no bare setInterval in window-level DSH services".
 *   4. `/dsh-ide/ide/inbox` accepts only 1000..55000 ms and falls back to the
 *      25 s default outside that window.
 */
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fixture = mkdtempSync(join(tmpdir(), 'dsh-ide-regression-'))
const root = dirname(fileURLToPath(import.meta.url)) + '/..'
process.env.DSH_HOME = join(fixture, 'dsh-home')
process.env.LOCALAPPDATA = join(fixture, 'localappdata')

function capture() {
	let settle
	const done = new Promise((resolve) => { settle = resolve })
	const res = {
		status: null,
		headers: null,
		body: null,
		headersSent: false,
		writableEnded: false,
		writeHead(status, headers) {
			this.status = status
			this.headers = headers
			this.headersSent = true
		},
		end(text) {
			this.body = text === undefined || text === '' ? undefined : JSON.parse(text)
			this.writableEnded = true
			settle()
		},
		destroy() { settle() },
	}
	return { res, done }
}

function postReq(body) {
	const stream = Readable.from([Buffer.from(JSON.stringify(body), 'utf8')])
	stream.method = 'POST'
	stream.headers = { 'content-type': 'application/json' }
	return stream
}

// ---- 1. inject-scope flap must not teardown Launch -----------------------
{
	const { attachPeer } = await import('../src/adapters/dsh-channel/attach.ts')

	const connection = {
		disposed: false,
		createPeer() {
			return {
				id: 'peer-flap',
				principal: { kind: 'editor' },
				signal: { aborted: false, addEventListener() {} },
				dispose: async () => {},
			}
		},
		authentication: { register: () => async () => {} },
	}
	const webServer = { port: 45999, register: () => () => {} }

	const outerDisposers = []
	const innerDisposers = []
	let peerInject

	function makeScope(disposers) {
		return {
			effect(factory) {
				const dispose = factory()
				if (typeof dispose === 'function') disposers.push(dispose)
				return dispose
			},
		}
	}

	const outer = makeScope(outerDisposers)
	outer.connection = connection
	outer['connection.authentication'] = connection.authentication
	outer.webServer = webServer
	outer.inject = (deps, cb) => {
		if (Array.isArray(deps) && deps.includes('webServer')) {
			peerInject = cb
			return () => {}
		}
		// access policy injection
		const scope = makeScope(outerDisposers)
		scope.remoteAccess = { registerPolicy: () => () => {} }
		scope.typert = { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] }
		scope.sessions = { list: () => [] }
		scope.workspaceRegistry = { list: () => [] }
		cb(scope)
		return () => {}
	}

	let teardowns = 0
	const launch = {
		appDir: null,
		getStartup: () => ({ target: 'desktop', launchIde: false, source: 'default' }),
		setStartup: () => ({ ok: false }),
		getState: () => ({}),
		start: async () => ({ ok: false }),
		teardown: () => { teardowns += 1 },
		getIdePid: () => null,
		borrowManifestPath: () => join(fixture, 'borrow-manifest.json'),
		onPeerReady: () => {},
		installHostExitHooks: () => () => {},
	}
	const inbox = { ask() {}, take() {}, complete() {}, dispose() {} }

	attachPeer(outer, launch, inbox)
	assert.equal(typeof peerInject, 'function', 'attachPeer must inject webServer/connection')

	peerInject(makeScopeCallbacks(innerDisposers))
	// Simulate Cordis disposing the inject scope because the service flapped.
	for (const dispose of innerDisposers.splice(0).reverse()) {
		if (typeof dispose === 'function') dispose()
	}
	assert.equal(teardowns, 0, 'inject-scope flap must not dispose the Launch controller')
}

// The peer inject callback needs the same services as its outer scope.
function makeScopeCallbacks(disposers) {
	const connection = {
		disposed: false,
		createPeer() {
			return {
				id: 'peer-flap-2',
				principal: { kind: 'editor' },
				signal: { aborted: false, addEventListener() {} },
				dispose: async () => {},
			}
		},
		authentication: { register: () => async () => {} },
	}
	const scope = {
		effect(factory) {
			const dispose = factory()
			if (typeof dispose === 'function') disposers.push(dispose)
			return dispose
		},
	}
	scope.connection = connection
	scope['connection.authentication'] = connection.authentication
	scope.webServer = { port: 45999, register: () => () => {} }
	return scope
}

// ---- 2. concurrent launch must be rejected as busy ----------------------
{
	const { createOpenRouteHandlers } = await import('../src/adapters/dsh-channel/open-routes.ts')
	let starts = 0
	const handlers = createOpenRouteHandlers({
		admitsLaunch: (_req, peer) => peer?.principal?.kind === 'editor',
		start: async () => {
			starts += 1
			await new Promise((resolve) => setTimeout(resolve, 25))
			return { ok: true, phase: 'running', pid: 1 }
		},
	})
	const first = capture()
	const second = capture()
	handlers.handleLaunch(postReq({ app: 'dsh-ide' }), first.res, { principal: { kind: 'editor' } })
	handlers.handleLaunch(postReq({ app: 'dsh-ide' }), second.res, { principal: { kind: 'editor' } })
	await Promise.all([first.done, second.done])
	assert.equal(starts, 1, 'only one launch may reach L2; the second must be rejected busy')
	const statuses = [first.res.status, second.res.status].sort()
	assert.deepEqual(statuses, [200, 409], 'second concurrent launch must answer 409 launch-busy')
}

// ---- 3. auto-context must not own an unbounded heartbeat ----------------
{
	const { installIdeAutoContext } = await import('../src/adapters/dsh-channel/auto-context.ts')
	const originalSetInterval = globalThis.setInterval
	let intervals = 0
	globalThis.setInterval = (...args) => {
		intervals += 1
		return originalSetInterval(...args)
	}
	let dispose
	try {
		const injected = new Map()
		const ctx = {
			effect(factory) {
				const d = factory()
				return d
			},
			inject(deps, cb) { injected.set(deps.join(','), cb) },
		}
		const inbox = {
			ask: async () => null,
			subscribePresence: () => () => {},
			subscribeNotify: () => () => {},
		}
		dispose = installIdeAutoContext(ctx, inbox, () => {})
		assert.equal(intervals, 0, 'auto-context must not create a bare heartbeat interval')
	} finally {
		globalThis.setInterval = originalSetInterval
		try { dispose?.() } catch { /* ignore */ }
	}
}

// ---- 4. inbox timeout clamp ---------------------------------
{
	const { createSession } = await import('../src/adapters/dsh-channel/session.ts')
	const routes = []
	const webServer = {
		port: 46001,
		register(route) { routes.push(route); return () => {} },
	}
	const seen = []
	const session = createSession({
		appDir: null,
		getState: () => ({ appDir: null, phase: 'ready' }),
		start: async () => ({ ok: false }),
		getStartup: () => ({ target: 'desktop', launchIde: false, source: 'default' }),
		setStartup: () => ({ ok: false }),
		webServer,
		credentialMatches: () => true,
		getCredential: () => 'cred',
		ensurePeer: () => ({ id: 'p', principal: { kind: 'editor' } }),
		inbox: {
			take(timeoutMs) { seen.push(timeoutMs); return Promise.resolve(null) },
			complete() {},
			notify() {},
		},
	})
	session.register()
	const inboxRoute = routes.find((route) => route.path === '/dsh-ide/ide/inbox')
	assert.ok(inboxRoute, 'inbox route registered')

	for (const [query, expected] of [['?timeoutMs=10', 25_000], ['?timeoutMs=60000', 25_000], ['?timeoutMs=5000', 5_000]]) {
		const { res, done } = capture()
		inboxRoute.handler(
			{ method: 'GET', url: `/dsh-ide/ide/inbox${query}`, headers: {} },
			res,
			{ principal: { kind: 'editor' } },
		)
		await done
		assert.equal(seen.at(-1), expected, `timeoutMs${query} must clamp to ${expected}`)
	}
	session.dispose()
}

// ---- 5. start() must not spawn after the controller was disposed ---------
{
	const { createLifecycleKernel } = await import('../src/kernel/lifecycle/controller.ts')
	const { createRuntimeAdapter } = await import('../src/adapters/runtime/runtime-adapter.ts')
	const controller = createLifecycleKernel({
		runtime: createRuntimeAdapter({ pluginRoot: root, configuredAppDir: join(fixture, 'no-app') }),
		clock: { now: () => Date.now() },
		trace: () => {},
	})
	controller.teardown('unit-test')
	const outcome = await controller.start('after-teardown')
	assert.equal(outcome.ok, false, 'a disposed controller must not launch')
	assert.match(String(outcome.error), /unloading|disposed/, 'the refusal names the lifecycle reason')
}

// ---- 6. read-only control routes reject writers ------------------
{
	const { createSession } = await import('../src/adapters/dsh-channel/session.ts')
	const routes = []
	const session = createSession({
		appDir: null,
		getState: () => ({ appDir: null, phase: 'ready' }),
		start: async () => ({ ok: false }),
		getStartup: () => ({ target: 'desktop', launchIde: false, source: 'default' }),
		setStartup: () => ({ ok: false }),
		webServer: { port: 46002, register(route) { routes.push(route); return () => {} } },
		credentialMatches: () => true,
		getCredential: () => 'cred',
		ensurePeer: () => ({ id: 'p', principal: { kind: 'editor' } }),
		inbox: { take: async () => null, complete() {}, notify() {} },
	})
	session.register()
	for (const path of ['/dsh-ide/hello', '/dsh-ide/render', '/dsh-ide/routes']) {
		const route = routes.find((row) => row.path === path)
		assert.ok(route, `${path} registered`)
		const { res, done } = capture()
		route.handler({ method: 'POST', url: path, headers: {} }, res, { principal: { kind: 'editor' } })
		await done
		assert.equal(res.status, 405, `${path} must reject POST`)
	}
	session.dispose()
}

rmSync(fixture, { recursive: true, force: true })
// Late traces must not leak the removed fixture; sweep again at exit.
process.once('exit', () => rmSync(fixture, { recursive: true, force: true }))
console.log('OK lifecycle regressions: flap keeps launch, launch is serialized, auto-context is event-driven, inbox clamp, read routes reject POST')
