#!/usr/bin/env node
/**
 * AO-17 P0 — window registry (kernel) + C1 window routes.
 *
 * Pure kernel checks: lifecycle transitions, focus exclusivity, workspace
 * normalisation (case/slash/trailing slash), routing priority from plan 33 §5.2.
 * HTTP checks: POST /dsh-ide/ide/window accepts events (200) and rejects bad
 * payloads / unknown ids (400); GET /dsh-ide/ide/windows lists live windows.
 */
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { createWindowRegistry, normaliseWorkspacePath } from '../src/kernel/capability/window-registry.ts'
import { createSession } from '../src/adapters/dsh-channel/session.ts'
import { SESSION_PATHS } from '../src/adapters/dsh-channel/paths.ts'

// ---- kernel registry -------------------------------------------------------
{
	const reg = createWindowRegistry()
	assert.equal(normaliseWorkspacePath('C:\\Work\\Proj\\'), 'c:/work/proj')
	assert.equal(normaliseWorkspacePath('c:/work/proj'), 'c:/work/proj')
	assert.equal(normaliseWorkspacePath('   '), null)

	assert.equal(reg.route({ workspace: 'c:/work/a' }), null, 'empty registry routes nowhere')
	assert.equal(reg.route({}, { readOnlySafe: false }), null)

	assert.equal(reg.apply({ type: 'ready', windowId: 'w1' }).ok, false, 'ready before opened is unknown')
	assert.equal(reg.apply({ type: 'opened', windowId: 'w1', workspace: 'C:/Work/A', focused: true, rendererPid: 101 }).ok, true)
	assert.equal(reg.apply({ type: 'opened', windowId: 'w1' }).ok, false, 'duplicate open rejected')
	assert.equal(reg.route({ workspace: 'c:/work/a' }), null, 'opened-but-not-ready windows are not routed')

	const r1 = reg.apply({ type: 'ready', windowId: 'w1' })
	assert.equal(r1.ok, true)
	assert.equal(r1.window.workspace, 'c:/work/a')
	assert.equal(r1.window.focused, true)

	assert.equal(reg.apply({ type: 'opened', windowId: 'w2', workspace: 'C:/Work/B' }).ok, true)
	assert.equal(reg.apply({ type: 'ready', windowId: 'w2' }).ok, true)

	// Same workspace wins over focus.
	reg.apply({ type: 'focus', windowId: 'w2' })
	assert.equal(reg.get('w1').focused, false, 'focus is exclusive')
	assert.equal(reg.get('w2').focused, true)
	assert.equal(reg.route({ workspace: 'c:/work/a' }).windowId, 'w1', 'workspace match beats focused window')
	assert.equal(reg.route({}).windowId, 'w2', 'no target → focused window is the default target')
	assert.equal(reg.route({}, { readOnlySafe: false }).windowId, 'w2')

	// Explicit target overrides everything; unknown/not-ready target → null (no silent cross-window).
	assert.equal(reg.route({ windowId: 'w1' }).windowId, 'w1', 'explicit windowId routes to that window')
	assert.equal(reg.route({ windowId: 'nope' }), null, 'unknown explicit windowId does not fall back')
	assert.equal(reg.route({ windowId: 'w2', workspace: 'c:/work/a' }).windowId, 'w2', 'explicit id wins over workspace')

	// Workspace given but no ready window matches: non-read-only must not cross to another window.
	assert.equal(reg.route({ workspace: 'c:/work/zzz' }), null, 'unknown workspace → null for UI capability')
	assert.equal(reg.route({ workspace: 'c:/work/zzz' }, { readOnlySafe: true }).windowId, 'w2', 'read-only-safe may use a ready window')

	// focus:false event clears focus; blur clears it.
	assert.equal(reg.apply({ type: 'focus', windowId: 'w2', focused: false }).ok, true)
	assert.equal(reg.get('w2').focused, false)
	assert.equal(reg.route({}), null, 'no focused window and no target → null')

	// workspace-changed rebinds.
	assert.equal(reg.apply({ type: 'workspace-changed', windowId: 'w1', workspace: 'C:/Work/C' }).ok, true)
	assert.equal(reg.get('w1').workspace, 'c:/work/c')
	assert.equal(reg.route({ workspace: 'c:/work/a' }), null, 'old workspace no longer matches')

	// closing removes from routing; closed keeps record but rejects further events.
	assert.equal(reg.apply({ type: 'closing', windowId: 'w1' }).ok, true)
	assert.equal(reg.route({ windowId: 'w1' }), null, 'closing window is not routed')
	assert.equal(reg.apply({ type: 'closed', windowId: 'w1' }).ok, true)
	assert.equal(reg.apply({ type: 'focus', windowId: 'w1' }).ok, false, 'closed window rejects events')
	assert.equal(reg.apply({ type: 'bogus', windowId: 'w2' }).ok, false, 'unknown event type rejected')
	assert.equal(reg.apply({ type: 'focus' }).ok, false, 'missing windowId rejected')
	assert.deepEqual(reg.live().map((w) => w.windowId), ['w2'], 'live excludes closed windows')
}

// ---- C1 routes -----------------------------------------------------------
function callHandler(route, method, payload) {
	return new Promise((resolve, reject) => {
		const body = payload === undefined ? '' : JSON.stringify(payload)
		const req = new PassThrough()
		req.method = method
		req.headers = { authorization: 'DshEditor cred', 'content-type': 'application/json' }
		let status = 0
		let text = ''
		const res = {
			headersSent: false, writableEnded: false,
			writeHead(code) { status = code },
			end(t) { text = t || ''; resolve({ status, body: text ? JSON.parse(text) : null }) },
		}
		try { route.handler(req, res, { principal: { kind: 'editor' } }) } catch (e) { reject(e); return }
		if (method !== 'POST' || body) { req.end(body) } else { req.end() }
	})
}

{
	const routes = []
	const webServer = { port: 64001, exact: new Map(), prefixes: new Map(), upgrades: new Map(), register(route) { routes.push(route); return () => {} }, readResource: async () => new Response('ok') }
	const registry = createWindowRegistry()
	const session = createSession({
		appDir: 'D:/app',
		getState: () => ({ phase: 'ready', at: null, reason: null, pid: null, error: null, installOk: true, appDir: 'D:/app' }),
		getStartup: () => ({ target: 'desktop', defaultTarget: 'desktop', lastSurface: null, launchIde: false, source: 'policy' }),
		setStartup: () => ({ ok: false }),
		start: async () => ({ ok: true }),
		webServer,
		credentialMatches: (v) => v === 'cred',
		getCredential: () => 'cred',
		ensurePeer: () => ({ principal: { kind: 'editor' } }),
		inbox: { take: async () => null, complete: () => ({ ok: true }), notify: () => ({ ok: true }) },
		windowRegistry: registry,
	})
	session.register()
	const ev = routes.find((r) => r.path === SESSION_PATHS.windowEvent)
	const ls = routes.find((r) => r.path === SESSION_PATHS.windowList)
	assert.ok(ev && ls, 'window routes registered')
	assert.equal(SESSION_PATHS.windowEvent, '/dsh-ide/ide/window')
	assert.equal(SESSION_PATHS.windowList, '/dsh-ide/ide/windows')

	let r = await callHandler(ev, 'POST', { type: 'opened', windowId: 'w1', workspace: 'C:/Work/A', focused: true })
	assert.equal(r.status, 200); assert.equal(r.body.ok, true)
	r = await callHandler(ev, 'POST', { type: 'ready', windowId: 'w1' })
	assert.equal(r.status, 200); assert.equal(r.body.window.state, 'ready')
	r = await callHandler(ev, 'POST', { type: 'ready', windowId: 'nope' })
	assert.equal(r.status, 400); assert.equal(r.body.ok, false)
	r = await callHandler(ev, 'GET')
	assert.equal(r.status, 405, 'window event is POST only')
	r = await callHandler(ls, 'GET')
	assert.equal(r.status, 200); assert.equal(r.body.count, 1); assert.equal(r.body.windows[0].windowId, 'w1')
	r = await callHandler(ls, 'POST', {})
	assert.equal(r.status, 405, 'window list is GET only')
	r = await callHandler(ev, 'POST', 'not-an-object')
	assert.equal(r.status, 400, 'non-object body rejected')
	session.dispose()
}

console.log('OK ao17 window registry: lifecycle + focus + workspace normalisation + route priority; C1 /ide/window + /ide/windows routes')
