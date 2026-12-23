#!/usr/bin/env node
/**
 * H11=A — behaviour baseline gate (frozen external shape).
 *
 * Locks only the CONTRACT SHAPE, never dynamic values:
 *   1. C1 route table: SESSION_PATHS keys/suffixes + routeSnapshot() top-level key set
 *   2. /hello top-level key set (+ startup/state block key sets)
 *   3. the nine-code closed set (BUS_ERROR_CODES)
 *   4. shutdown stage names and budget (SHUTDOWN_TOTAL_MS + stage budget set)
 *   5. process report op shape (reportProcess register / exit)
 *
 * Any change to these key sets means a contract change (C1/C2 frozen by H1).
 */
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { SESSION_PATHS, SESSION_ROOT } = await import('../src/adapters/dsh-channel/paths.ts')
const { createSession } = await import('../src/adapters/dsh-channel/session.ts')
const { BUS_ERROR_CODES } = await import('../src/kernel/bridge/bus.ts')
const { SHUTDOWN_TOTAL_MS, createShutdownSequence } = await import('../src/kernel/lifecycle/shutdown-sequence.ts')
const { createLifecycleKernel } = await import('../src/kernel/lifecycle/controller.ts')
const { createRuntimeAdapter } = await import('../src/adapters/runtime/runtime-adapter.ts')

// ── 1. C1 route table: SESSION_PATHS (control routes) + routeSnapshot() ──
assert.equal(SESSION_ROOT, '/dsh-ide', 'C1 root is frozen')
assert.deepEqual(
	Object.keys(SESSION_PATHS).sort(),
	['apps', 'bus', 'editorAi', 'hello', 'inbox', 'launch', 'notify', 'office', 'process', 'render', 'result', 'routes', 'startup', 'windowEvent', 'windowList'],
	'C1 SESSION_PATHS key set is frozen (12 routes + TF-10 office bridge + AO-17 P0 window registry routes)',
)

function makeWebServer() {
	const routes = []
	const webServer = {
		port: 62100,
		exact: new Map(),
		prefixes: new Map([['/assets', { kind: 'prefix', resource: true }]]),
		upgrades: new Map(),
		fallback: () => new Response('x'),
		register(route) {
			routes.push(route)
			return () => {}
		},
	}
	return { webServer, routes }
}

function makeSession(webServer, overrides = {}) {
	return createSession({
		appDir: 'D:/app',
		getState: () => ({ phase: 'ready', at: null, reason: null, pid: null, error: null, installOk: true, appDir: 'D:/app' }),
		start: async () => ({ ok: true }),
		getStartup: () => ({ target: 'desktop', defaultTarget: 'desktop', lastSurface: null, launchIde: false, source: 'policy' }),
		setStartup: () => ({ ok: false }),
		webServer,
		credentialMatches: () => true,
		getCredential: () => 'cred',
		ensurePeer: () => ({ principal: { kind: 'editor' } }),
		inbox: { take: async () => null, complete: () => ({ ok: true }), notify: () => ({ ok: true }) },
		...overrides,
	})
}

function captureJson(handler, method = 'GET') {
	let body
	const res = {
		headersSent: false, writableEnded: false,
		writeHead() {}, end(text) { body = JSON.parse(text) },
	}
	handler({ method, headers: {}, url: '/dsh-ide/routes' }, res, { principal: { kind: 'editor' } })
	return body
}

{
	const { webServer, routes } = makeWebServer()
	const session = makeSession(webServer)
	session.register()
	const routesRoute = routes.find((r) => r.path === SESSION_PATHS.routes)
	assert.ok(routesRoute, 'routes route is registered')
	const snap = captureJson(routesRoute.handler)
	assert.deepEqual(Object.keys(snap).sort(), ['exact', 'fallback', 'ok', 'prefixes', 'upgrades', 'version'], 'routeSnapshot() top-level key set')
	assert.equal(snap.version, 1, 'routeSnapshot version is 1')
	assert.ok(Array.isArray(snap.exact) && Array.isArray(snap.prefixes) && Array.isArray(snap.upgrades))
	for (const row of [...snap.exact, ...snap.prefixes]) {
		assert.deepEqual(Object.keys(row).sort(), ['kind', 'path', 'resource'], 'routeSnapshot row key set')
	}
	if (snap.upgrades.length > 0) assert.deepEqual(Object.keys(snap.upgrades[0]).sort(), ['path'], 'upgrade row key set')
	assert.equal(typeof snap.fallback, 'boolean')
	session.dispose()
}

// ── 2. /hello top-level key set ───────────────────
{
	const { webServer, routes } = makeWebServer()
	const session = makeSession(webServer)
	session.register()
	const hello = routes.find((r) => r.path === SESSION_PATHS.hello)
	assert.ok(hello, 'hello route is registered')
	const body = captureJson(hello.handler)
	assert.deepEqual(
		Object.keys(body).sort(),
		['apiBase', 'appDir', 'autoLaunch', 'ok', 'port', 'renderPath', 'startup', 'state', 'version', 'wsPath'],
		'/hello top-level key set is frozen',
	)
	assert.deepEqual(Object.keys(body.startup).sort(), ['launchIde', 'source', 'target'], '/hello.startup key set')
	assert.deepEqual(Object.keys(body.state).sort(), ['at', 'error', 'installOk', 'phase', 'pid', 'reason'], '/hello.state key set')
	assert.equal(body.renderPath, SESSION_PATHS.render)
	assert.equal(body.wsPath, '/api/remote.mux')
	session.dispose()
}

// ── 3. nine-code closed set (C2) ─────────────────
assert.deepEqual(
	[...BUS_ERROR_CODES].sort(),
	['cancelled', 'degraded', 'handler-threw', 'internal', 'invalid-envelope', 'invalid-payload', 'surface-unavailable', 'timeout', 'unknown-command'],
	'C2 error code closed set is exactly nine codes',
)

// ── 4. shutdown stage names and budget ───────────────────
assert.equal(SHUTDOWN_TOTAL_MS, 10_000, 'shutdown total budget is 10 s')
{
	const seq = createShutdownSequence({ now: () => 1000 })
	const snap = await seq.run('baseline')
	assert.deepEqual(snap.stages.map((s) => s.stage), ['refuse', 'drain', 'flush', 'dispose', 'kill'], 'shutdown stage name order')
	const budgetByName = Object.fromEntries(snap.stages.map((s) => [s.stage, s.budgetMs]))
	assert.equal(budgetByName.refuse, 0, 'refuse slice is 0')
	assert.equal(budgetByName.drain, 3000, 'drain slice is 3 s')
	assert.equal(budgetByName.flush, 1000, 'flush slice is 1 s')
	assert.equal(budgetByName.dispose, 4000, 'dispose slice is 4 s')
	assert.ok(budgetByName.kill >= 0 && budgetByName.kill <= SHUTDOWN_TOTAL_MS, 'kill slice is the remaining budget within the 10 s ceiling')
}

// ── 5. process report op shape ───────────────────
{
	const runtime = createRuntimeAdapter({ pluginRoot: join(here, '..'), configuredAppDir: join(process.cwd(), 'no-app-here') })
	const kernel = createLifecycleKernel({ runtime, clock: { now: () => Date.now() }, trace: () => {} })
	const register = kernel.reportProcess({ op: 'register', kind: 'utility:extensionHost', pid: 23456, label: 'x', parentPid: 1 })
	assert.equal(register.ok, true)
	assert.deepEqual(Object.keys(register).sort(), ['id', 'live', 'ok', 'op'], 'reportProcess register result key set')
	assert.equal(register.op, 'register')
	assert.equal(typeof register.id, 'string')
	const exit = kernel.reportProcess({ op: 'exit', pid: 23456 })
	assert.equal(exit.ok, true)
	assert.deepEqual(Object.keys(exit).sort(), ['live', 'marked', 'ok', 'op', 'pid'], 'reportProcess exit result key set')
	assert.equal(exit.op, 'exit')
	const bad = kernel.reportProcess({ op: 'nope', pid: 1 })
	assert.equal(bad.ok, false)
	assert.deepEqual(Object.keys(bad).sort(), ['error', 'ok'], 'reportProcess unknown-op result key set')
	kernel.teardown('baseline-dispose')
}

console.log('OK behavior baseline: routeSnapshot key set, /hello keys, 9-code closed set, shutdown stages, process report op shape')
