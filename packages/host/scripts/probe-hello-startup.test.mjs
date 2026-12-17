#!/usr/bin/env node
/**
 * GET /dsh-ide/hello must report the real startup decision, not any stale row
 * field. Policy target=desktop must not claim the IDE will auto-open.
 *
 * Wire compat: `autoLaunch` stays on the payload as an alias of `launchIde`.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSession } from '../src/adapters/dsh-channel/session.ts'
import { SESSION_PATHS } from '../src/adapters/dsh-channel/paths.ts'

const { pluginRoot: root, repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const sessionSrc = readFileSync(join(root, 'src/adapters/dsh-channel/session.ts'), 'utf8')
const protocol = readFileSync(
	join(repoRoot, 'packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts'),
	'utf8',
)

assert.match(sessionSrc, /getStartup\(\)/, 'hello must read getStartup()')
assert.match(sessionSrc, /startup:\s*\{/, 'hello must expose startup policy block')
assert.match(protocol, /interface IDshHello/)
assert.match(protocol, /readonly autoLaunch: boolean/)
assert.match(protocol, /readonly startup\?:/, 'IDE hello type must know the startup block')

function captureHello(getStartup) {
	/** @type {Array<{ path: string, handler: Function }>} */
	const routes = []
	const webServer = {
		port: 63982,
		exact: new Map(),
		prefixes: new Map(),
		upgrades: new Map(),
		register(route) {
			routes.push(route)
			return () => {
				const i = routes.indexOf(route)
				if (i >= 0) routes.splice(i, 1)
			}
		},
		readResource: async () => new Response('ok'),
	}
	const session = createSession({
		appDir: 'D:/app',
		getState: () => ({
			phase: 'ready',
			at: '2026-01-01T00:00:00.000Z',
			reason: 'test',
			pid: null,
			error: null,
			installOk: true,
			appDir: 'D:/app',
		}),
		getStartup,
		setStartup: () => ({ ok: false }),
		start: async () => ({ ok: true }),
		webServer,
		credentialMatches: () => true,
		getCredential: () => 'cred',
		ensurePeer: () => ({ principal: { kind: 'editor' } }),
		inbox: { take: async () => null, complete: () => ({ ok: true }), notify: () => ({ ok: true }) },
	})
	session.register()
	const hello = routes.find((r) => r.path === SESSION_PATHS.hello)
	assert.ok(hello, 'hello route registered')

	/** @type {unknown} */
	let body
	const res = {
		headersSent: false,
		writableEnded: false,
		writeHead() {},
		end(text) {
			body = JSON.parse(text)
		},
	}
	hello.handler({ method: 'GET', headers: {} }, res, { principal: { kind: 'editor' } })
	session.dispose()
	return body
}

{
	const body = captureHello(() => ({
		target: 'desktop',
		defaultTarget: 'desktop',
		lastSurface: null,
		launchIde: false,
		source: 'policy',
	}))
	assert.equal(body.ok, true)
	assert.equal(body.autoLaunch, false, 'hello.autoLaunch aliases launchIde')
	assert.deepEqual(body.startup, {
		target: 'desktop',
		launchIde: false,
		source: 'policy',
	})
}

{
	const body = captureHello(() => ({
		target: 'ide',
		defaultTarget: 'desktop',
		lastSurface: 'ide',
		launchIde: true,
		source: 'policy',
	}))
	assert.equal(body.autoLaunch, true)
	assert.equal(body.startup.launchIde, true)
	assert.equal(body.startup.target, 'ide')
}

console.log('OK hello startup: autoLaunch aliases launchIde; policy block present')
