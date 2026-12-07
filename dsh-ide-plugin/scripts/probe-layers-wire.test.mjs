#!/usr/bin/env node
/**
 * L1→L2→L3→L4 assembly wire: index only assembles; catalog hits session launch;
 * peer calls launch.start; agent asks inbox (assembly-owned).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const index = readFileSync(join(root, 'index.js'), 'utf8')
const catalog = readFileSync(join(root, 'catalog/client.js'), 'utf8')
const attach = readFileSync(join(root, 'peer/attach.mjs'), 'utf8')
const session = readFileSync(join(root, 'peer/session.mjs'), 'utf8')
const openRoutes = readFileSync(join(root, 'peer/open-routes.mjs'), 'utf8')
const agentAttach = readFileSync(join(root, 'agent/attach.mjs'), 'utf8')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

// Assembly
assert.match(index, /createLaunchController/)
assert.match(index, /attachPeer/)
assert.match(index, /attachAgent/)
assert.match(index, /createInbox/)
assert.match(index, /from ['"]\.\/agent\/inbox\.mjs['"]/)
assert.doesNotMatch(index, /from ['"]\.\/catalog\//)
assert.doesNotMatch(index, /createDoor|createTicket|host\//)

// L1 → L3 HTTP (not module import)
assert.match(catalog, /LAUNCH_ROUTE\s*=\s*['"]\/dsh-ide\/launch['"]/)
assert.match(catalog, /credentials:\s*['"]same-origin['"]/)
assert.doesNotMatch(catalog, /from ['"]\.\.\/launch\/|from ['"]\.\.\/peer\//)

// L3 → L2
assert.match(attach, /launch\.start/)
assert.match(attach, /editorCredential:\s*bridge\.credential/)
assert.match(attach, /launch\.onPeerReady/)
assert.match(session, /createOpenRouteHandlers/)
assert.match(openRoutes, /start\(/)

// L4 ← assembly inbox (Agent does not create inbox)
assert.match(agentAttach, /registerIdeTools/)
assert.match(agentAttach, /installIdeAutoContext/)
assert.doesNotMatch(agentAttach, /createInbox|from ['"]\.\/inbox/)

// Package ships all four rooms
assert.equal(pkg.exports['./client'], './catalog/client.js')
assert.ok(pkg.files.includes('catalog/**'))
assert.ok(pkg.files.includes('launch/**'))
assert.ok(pkg.files.includes('peer/**'))
assert.ok(pkg.files.includes('agent/**'))
assert.ok(!pkg.files.some((f) => f.startsWith('host/') || f.startsWith('lib/')))

console.log('OK L1↔L2↔L3↔L4 assembly wire (catalog → peer → launch; agent asks inbox)')
