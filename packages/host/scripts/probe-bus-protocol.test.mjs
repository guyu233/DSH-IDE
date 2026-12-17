/**
 * W3 桥总线 · protocol source-level guard:
 *   - no bare CustomEvent request paths remain (dsh-ide:command / has-command /
 *     query-editor-context / command-ack)
 *   - the bus route + capability + bus entry exist
 *   - no bridge-schema directory / fourth package / mirrored envelope schema
 *   - dsh-ide: prefix kept; push events are not envelopes
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const read = (rel) => readFileSync(join(root, rel), 'utf8')

const catalogSrc = ['00-prelude.js', '10-i18n.js', '20-workspace-launch.js', '30-catalog-ui.js', '40-composer.js', '50-face-dnd.js', '60-bridge-apply.js']
	.map(f => read('packages/host/catalog/src/' + f)).join('\n')
const catalogClient = read('packages/host/catalog/client.js')
const workbenchDir = 'packages/workbench/src/vs/workbench/contrib/dsh/browser'

// 1. old fire-and-forget request events are gone from shipped code + catalog source
for (const word of ['dsh-ide:command', 'dsh-ide:has-command', 'dsh-ide:query-editor-context', 'dsh-ide:command-ack']) {
	assert.equal(catalogSrc.includes(word), false, `catalog src still mentions ${word}`)
	assert.equal(catalogClient.includes(word), false, `catalog client.js still mentions ${word}`)
}
const oldBridgeFile = join(root, workbenchDir, 'commands/dshIdeCommandBridge.ts')
assert.equal(existsSync(oldBridgeFile), false, 'dshIdeCommandBridge.ts (old bare event listener) is removed')

// 2. the new bus pieces are present and named as frozen (08 §2.3)
const protocol = read('packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts')
assert.match(protocol, /bus: `\$\{DSH_SESSION_ROOT\}\/ide\/bus`/, 'DSH_SESSION.bus is the one-source route')
const paths = read('packages/host/src/adapters/dsh-channel/paths.ts')
assert.match(paths, /bus: `\$\{SESSION_ROOT\}\/ide\/bus`/, 'generated SESSION_PATHS.bus exists')
const session = read('packages/host/src/adapters/dsh-channel/session.ts')
assert.match(session, /SESSION_PATHS\.bus/, 'session registers the bus route')
const busHost = read('packages/host/src/adapters/bridge/command-bus.ts')
assert.match(busHost, /importHostPackage\(SCHEMA_MODULE\)|importHostPackage\('@deepseek-ai\/dsh-client-connection'\)/, 'host bus uses importHostPackage for the real DSH zod schema')
assert.match(busHost, /clientRequestSchema/, 'host validates clientRequestSchema')
assert.match(busHost, /serverResponseSchema/, 'host emits serverResponseSchema')
assert.match(busHost, /rpcErrorSchema/, 'host knows rpcErrorSchema export')
const wbBus = read(workbenchDir + '/commands/dshIdeBus.ts')
assert.match(wbBus, /executeDshBusCommand/, 'workbench bus executor exists')
assert.match(wbBus, /CommandsRegistry\.getCommand\(method\)/, 'bus dispatch goes through CommandsRegistry.getCommand')
assert.match(wbBus, /commandService\.executeCommand\(method, \.\.\.normalized\.args\)/, 'bus dispatch executes the workbench command')
assert.match(read(workbenchDir + '/capabilities/dshCapabilityHandlers.ts'), /case 'ide\.bus'/, 'inbox carrier capability wired')
assert.match(read('packages/host/catalog/src/50-face-dnd.js'), /const DSH_IDE_BUS_ROUTE = '\/dsh-ide\/ide\/bus'/, 'catalog page half posts the bus route')
assert.match(catalogSrc, /request\(method, payload, options\)/, 'catalog face exposes request()')

// 3. no bridge-schema directory / no fourth workspace package / no second envelope copy
assert.equal(existsSync(join(root, 'bridge-schema')), false, 'no bridge-schema dir')
assert.equal(existsSync(join(root, 'packages/bridge-schema')), false, 'no bridge-schema package')
const pkgJson = JSON.parse(read('package.json'))
const ws = JSON.stringify(pkgJson.workspaces ?? [])
assert.equal(ws.includes('bridge-schema'), false, 'no bridge-schema workspace entry')
const hostPkg = JSON.parse(read('packages/host/package.json'))
assert.equal(hostPkg.dependencies?.zod, undefined, 'host must not add its own zod dependency (uses importHostPackage)')

// 4. push events keep the dsh-ide: prefix and are not request envelopes
assert.match(read(workbenchDir + '/capabilities/dshEditorContextBridge.ts'), /'dsh-ide:editor-context'/, 'editor-context push kept')
assert.equal(read(workbenchDir + '/capabilities/dshEditorContextBridge.ts').includes('query-editor-context'), false, 'query event gone')
assert.match(catalogSrc, /'dsh-ide:workspace'/, 'workspace push kept')

console.log('OK bus protocol: old request events gone / bus route wired / no mirror schema / push intact')
