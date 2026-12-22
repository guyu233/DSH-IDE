#!/usr/bin/env node
/**
 * G16 behavioral pin (形态重构 M1):
 *   folders[0] already present + Host bridge installs late → setWorkspace
 *   still lands so getWorkspace() === folders[0]. Empty window still clears (G13).
 *
 * Mirrors DshSurfaceService.pushWorkspace tryPush/short-poll ownership without
 * booting Electron: the Surface algorithm is re-expressed against a fake bridge.
 */
import assert from 'node:assert/strict'

function makePushWorkspace(getFolders0, getBridge) {
	let timer
	let disposed = false
	const clear = () => {
		if (timer !== undefined) {
			clearInterval(timer)
			timer = undefined
		}
	}
	const tryPush = () => {
		const api = getBridge()
		if (api === undefined || typeof api.setWorkspace !== 'function') {
			return false
		}
		const folder = getFolders0()
		if (folder === undefined) {
			api.setWorkspace('')
			return true
		}
		const path = folder
		if (typeof api.getWorkspace === 'function' && api.getWorkspace() === path) {
			return true
		}
		api.setWorkspace(path)
		return true
	}
	const pushWorkspace = () => {
		clear()
		if (tryPush()) {
			return
		}
		const started = Date.now()
		timer = setInterval(() => {
			if (tryPush() || Date.now() - started > 15_000 || disposed) {
				clear()
			}
		}, 20)
	}
	return {
		pushWorkspace,
		dispose: () => {
			disposed = true
			clear()
		},
	}
}

// --- late bridge: folder present before setWorkspace exists -----------------
{
	let bridge
	const held = []
	const folders0 = 'D:/repo'
	const ctl = makePushWorkspace(
		() => folders0,
		() => bridge,
	)
	ctl.pushWorkspace()
	assert.equal(held.length, 0, 'no setWorkspace before bridge exists')
	bridge = {
		setWorkspace(path) {
			held.push(path)
		},
		getWorkspace() {
			return held.at(-1) ?? null
		},
	}
	await new Promise(r => setTimeout(r, 60))
	assert.equal(held.at(-1), folders0, 'late bridge receives folders[0]')
	assert.equal(bridge.getWorkspace(), folders0, 'getWorkspace === folders[0] after late push')
	ctl.dispose()
}

// --- G13: empty window clears even if bridge is late ------------------------
{
	let bridge
	const held = []
	const ctl = makePushWorkspace(
		() => undefined,
		() => bridge,
	)
	ctl.pushWorkspace()
	bridge = {
		setWorkspace(path) {
			held.push(path)
		},
		getWorkspace() {
			return held.at(-1) ?? 'stale'
		},
	}
	await new Promise(r => setTimeout(r, 60))
	assert.equal(held.at(-1), '', 'empty window clears bridge workspace')
	assert.equal(bridge.getWorkspace(), '', 'getWorkspace empty after clear')
	ctl.dispose()
}

// --- already matching: no redundant setWorkspace after first land -----------
{
	const held = []
	const bridge = {
		setWorkspace(path) {
			held.push(path)
		},
		getWorkspace() {
			return held.at(-1) ?? null
		},
	}
	const ctl = makePushWorkspace(
		() => 'D:/repo',
		() => bridge,
	)
	ctl.pushWorkspace()
	assert.equal(held.length, 1)
	ctl.pushWorkspace()
	assert.equal(held.length, 1, 'idempotent when getWorkspace already matches')
	ctl.dispose()
}

console.log('OK G16 workspace push: late bridge lands folders[0]; empty clears; idempotent')
