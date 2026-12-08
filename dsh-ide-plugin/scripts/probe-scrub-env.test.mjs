#!/usr/bin/env node
/**
 * ideLaunchEnv must drop Electron / parent-editor identity and stamp DSH_PARENT_PID.
 */
import assert from 'node:assert/strict'
import { ideLaunchEnv } from '../launch/scrub-env.mjs'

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
