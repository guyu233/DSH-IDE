#!/usr/bin/env node
/**
 * Cursor Z3t-shaped openIde decisions for this Door.
 */
import assert from 'node:assert/strict'
import {
	decideOpenIde,
	isOutsideIdeWorkspace,
	normalizeIdePath,
	sameIdePath,
	shouldQuietLiveFocus,
	shouldShowWorkspaceInIdeBrowser,
} from '../lib/open-ide.mjs'

assert.equal(decideOpenIde({ live: false, path: 'D:\\proj' }).kind, 'cold')
assert.equal(decideOpenIde({ live: false, path: 'D:\\proj' }).path, 'D:\\proj')
assert.equal(decideOpenIde({ live: true, path: null }).kind, 'focus')
assert.equal(
	decideOpenIde({ live: true, path: 'D:\\proj', ideFolders: ['D:\\proj'] }).kind,
	'focus',
)
assert.equal(
	decideOpenIde({ live: true, path: 'D:\\other', ideFolders: ['D:\\proj'] }).kind,
	'open-folder',
)
assert.equal(
	decideOpenIde({ live: true, path: 'D:\\other', ideFolders: ['D:\\proj'] }).path,
	'D:\\other',
)

if (process.platform === 'win32') {
	assert.ok(sameIdePath('D:\\Proj\\', 'd:/proj'))
	assert.equal(normalizeIdePath('D:\\Proj\\'), normalizeIdePath('d:/proj'))
}

// Single-workspace identity ≠ filesystem jail
assert.equal(shouldShowWorkspaceInIdeBrowser('D:\\proj', null), true)
assert.equal(shouldShowWorkspaceInIdeBrowser('D:\\proj', 'D:\\proj'), true)
assert.equal(shouldShowWorkspaceInIdeBrowser('D:\\other', 'D:\\proj'), false)
assert.equal(isOutsideIdeWorkspace('D:\\proj\\src', 'D:\\proj'), false)
assert.equal(isOutsideIdeWorkspace('D:\\elsewhere\\file.ts', 'D:\\proj'), true)
assert.equal(isOutsideIdeWorkspace('D:\\elsewhere\\file.ts', null), false)

assert.equal(shouldQuietLiveFocus({ live: true, kind: 'focus', forceFocus: false }), true)
assert.equal(shouldQuietLiveFocus({ live: true, kind: 'focus', forceFocus: true }), false)
assert.equal(shouldQuietLiveFocus({ live: false, kind: 'focus', forceFocus: false }), false)
assert.equal(shouldQuietLiveFocus({ live: true, kind: 'cold', forceFocus: false }), false)

console.log('OK open-ide decide: cold / focus / open-folder + identity≠jail + quiet focus')
