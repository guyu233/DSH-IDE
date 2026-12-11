#!/usr/bin/env node
/**
 * L3 open-routes: launch failure mapping + busy contract (no flatten-all-to-502).
 * Scheme D: EditorPeer mount fail-closed; Door reverse-proxy retired.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mapLaunchFailure } from '../peer/open-routes.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const openRoutes = readFileSync(join(root, 'peer/open-routes.mjs'), 'utf8')
const bridge = readFileSync(join(root, 'peer/bridge.js'), 'utf8')
const attach = readFileSync(join(root, 'peer/attach.mjs'), 'utf8')
const session = readFileSync(join(root, 'peer/session.mjs'), 'utf8')
const endpoint = readFileSync(join(root, 'peer/endpoint.mjs'), 'utf8')

assert.match(openRoutes, /launch-busy/)
assert.match(openRoutes, /mapLaunchFailure/)
assert.match(openRoutes, /install-incomplete/)
assert.match(openRoutes, /openSettings:\s*parsed\.openSettings === true/, 'launch route must forward openSettings to L2 start')
const legacyEditorFactory = 'create' + 'Editor' + 'Peer'
const legacyInstaller = 'install' + 'Editor' + 'Peer' + 'Contract'
assert.match(bridge, /mountEditorSession/, 'bridge mounts the official editor session')
assert.doesNotMatch(bridge, new RegExp(legacyEditorFactory), 'bridge must not install an EditorPeer factory')
assert.doesNotMatch(bridge, new RegExp(legacyInstaller), 'bridge must not call a contract installer')
assert.doesNotMatch(bridge, /kind:\s*['"]owner['"]/)
assert.doesNotMatch(attach, /createTicket/)
assert.doesNotMatch(attach, /ticket:/)
assert.doesNotMatch(attach, /from ['"]\.\/door/)
assert.match(session, /return \{ register, dispose \}/)
assert.doesNotMatch(session, /function forwardHost|DOOR_PATHS\.web|httpRequest\(/)
assert.match(endpoint, /must not include ticket/)
assert.match(endpoint, /CREDENTIAL_FILE/)

const incomplete = mapLaunchFailure({
	ok: false,
	phase: 'install-failed',
	error: 'dsh-ide install incomplete; reload plugin to repair',
})
assert.equal(incomplete.status, 503)
assert.equal(incomplete.code, 'install-incomplete')

const generic = mapLaunchFailure({ ok: false, phase: 'failed', error: 'boom' })
assert.equal(generic.status, 502)
assert.equal(generic.code, 'launch-failed')
assert.equal(generic.message, 'boom', 'message must carry the concrete L2 error for the page toast')

const lock = mapLaunchFailure({ ok: false, error: 'IDE process started but code.lock missing' })
assert.equal(lock.code, 'launch-contract')
assert.match(lock.message, /code\.lock/)

const client = readFileSync(join(root, 'catalog/client.js'), 'utf8')
assert.match(client, /failureWithReason/)
assert.match(client, /Prefer `error`/)
assert.doesNotMatch(
	client,
	/if \(code === 'launch-failed' \|\| status === 502\) return t\('failureLaunch'\)/,
	'page toast must not swallow 502 reasons behind a generic failureLaunch',
)

console.log('OK L3 open-routes: failure map + busy + EditorPeer fail-closed')
