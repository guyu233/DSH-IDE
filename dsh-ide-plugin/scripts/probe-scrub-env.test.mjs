#!/usr/bin/env node
/**
 * ideLaunchEnv must drop Electron identity markers and stamp DSH_PARENT_PID.
 */
import assert from 'node:assert/strict'
import { ideLaunchEnv } from '../lib/scrub-env.mjs'

const scrubbed = () => ({
	PATH: '/usr/bin',
	ELECTRON_RUN_AS_NODE: '1',
	ELECTRON_NO_ATTACH_CONSOLE: '1',
	HOME: '/tmp',
})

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
console.log('OK ideLaunchEnv strips Electron identity + stamps parent pid + borrow env')
