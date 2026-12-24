#!/usr/bin/env node
/**
 * ideLaunchEnv must drop Electron / parent-editor identity and stamp DSH_PARENT_PID.
 */
import assert from 'node:assert/strict'
import { ideLaunchEnv } from '../src/adapters/runtime/scrub-env.ts'

const scrubbed = () => ({
	PATH: '/usr/bin',
	ELECTRON_RUN_AS_NODE: '1',
	ELECTRON_NO_ATTACH_CONSOLE: '1',
	HOME: '/tmp',
	VSCODE_IPC_HOOK: '\\\\.\\pipe\\parent-main-sock',
	VSCODE_ESM_ENTRYPOINT: 'vs/workbench/api/node/extensionHostProcess',
	VSCODE_PID: '999',
	VSCODE_NLS_CONFIG: '{"locale":"en"}',
	CHROME_CRASHPAD_PIPE_NAME: '\\\\.\\pipe\\crashpad_parent',
})

const withCred = ideLaunchEnv(scrubbed, 4242, {}, { editorCredential: 'secret-editor' })
assert.equal(withCred.DSH_EDITOR_CREDENTIAL, 'secret-editor')

// W2.5 closure: a custom DSH_HOME is re-stamped into the IDE child env so the
// IDE main reads the Host's isolated endpoint instead of ~/.dsh (scrub drops DSH_*).
const prevDshHome = process.env.DSH_HOME
process.env.DSH_HOME = 'C:\\temp\\custom-dsh-home'
const withHome = ideLaunchEnv(scrubbed, 4242, {})
assert.equal(withHome.DSH_HOME, 'C:\\temp\\custom-dsh-home')
delete process.env.DSH_HOME
const withHomeAbsent = ideLaunchEnv(scrubbed, 4242, {})
assert.equal(withHomeAbsent.DSH_HOME, undefined)
if (prevDshHome !== undefined) process.env.DSH_HOME = prevDshHome

const env = ideLaunchEnv(scrubbed, 4242, {
	DSH_IDE_BORROWED_NODE: 'C:\\DSH\\node.exe',
})
assert.equal(env.PATH, '/usr/bin')
assert.equal(env.HOME, '/tmp')
assert.equal(env.DSH_PARENT_PID, '4242')
assert.equal(env.VSCODE_DEV, '1')
assert.equal(env.DSH_IDE_BORROWED_NODE, 'C:\\DSH\\node.exe')
assert.equal(env.ELECTRON_RUN_AS_NODE, undefined)
assert.equal(env.ELECTRON_NO_ATTACH_CONSOLE, undefined)
assert.equal(env.VSCODE_IPC_HOOK, undefined)
assert.equal(env.VSCODE_ESM_ENTRYPOINT, undefined)
assert.equal(env.VSCODE_PID, undefined)
assert.equal(env.VSCODE_NLS_CONFIG, undefined)
assert.equal(env.CHROME_CRASHPAD_PIPE_NAME, undefined)
console.log('OK ideLaunchEnv strips Electron + parent-editor identity + stamps parent pid + borrow env')

// AO-17 P2: lsh.* settings stamped as DSH_IDE_LSH_* env (not dropped by scrub; invalid values omitted).
const { lshLaunchEnv } = await import('../src/adapters/runtime/launch.ts')
assert.deepEqual(lshLaunchEnv({ idleMs: 300000, maxServers: 4 }), { DSH_IDE_LSH_IDLE_MS: '300000', DSH_IDE_LSH_MAX_SERVERS: '4' })
assert.deepEqual(lshLaunchEnv({ idleMs: 60000, maxServers: 1, startupTimeoutMs: 15000 }), { DSH_IDE_LSH_IDLE_MS: '60000', DSH_IDE_LSH_MAX_SERVERS: '1', DSH_IDE_LSH_STARTUP_TIMEOUT_MS: '15000' })
assert.deepEqual(lshLaunchEnv({ idleMs: 0, maxServers: -1 }), {})
assert.deepEqual(lshLaunchEnv(undefined), {})
const stamped = Object.assign(Object.assign({}, env), lshLaunchEnv({ idleMs: 120000, maxServers: 3 }))
assert.equal(stamped.DSH_IDE_LSH_IDLE_MS, '120000'); assert.equal(stamped.DSH_IDE_LSH_MAX_SERVERS, '3')
console.log('OK lsh settings env: lshLaunchEnv maps idleMs/maxServers → DSH_IDE_LSH_IDLE_MS / DSH_IDE_LSH_MAX_SERVERS; invalid or missing omitted')

// AO-17 P2 batch29 lshLanguages: JSON text → DSH_IDE_LSH_LANGUAGES (trimmed); empty/whitespace/non-string omitted.
assert.deepEqual(lshLaunchEnv({ languages: '[{\"languageId\":\"json\",\"extensions\":[\".foo\"],\"script\":\"x.js\"}]' }), { DSH_IDE_LSH_LANGUAGES: '[{\"languageId\":\"json\",\"extensions\":[\".foo\"],\"script\":\"x.js\"}]' })
assert.deepEqual(lshLaunchEnv({ languages: '   ' }), {}); assert.deepEqual(lshLaunchEnv({ languages: undefined }), {})
assert.deepEqual(lshLaunchEnv({ idleMs: 60000, languages: '[]' }), { DSH_IDE_LSH_IDLE_MS: '60000', DSH_IDE_LSH_LANGUAGES: '[]' })
console.log('OK ao17-p2 batch29 lshLanguages env: lshLaunchEnv maps languages JSON text → DSH_IDE_LSH_LANGUAGES; blank omitted')