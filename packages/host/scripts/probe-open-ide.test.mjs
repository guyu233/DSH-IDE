#!/usr/bin/env node
/**
 * Open decision + ensure-only focus wire contract (no Host folder cache).
 */
import assert from 'node:assert/strict'
import {
	decideOpenIde,
	isEnsureOnlyFocus,
} from '../src/kernel/lifecycle/open-ide.ts'

assert.equal(decideOpenIde({ live: false, path: 'D:\\proj' }).kind, 'cold')
assert.equal(decideOpenIde({ live: false, path: 'D:\\proj' }).path, 'D:\\proj')
assert.equal(decideOpenIde({ live: true, path: null }).kind, 'focus')
assert.equal(decideOpenIde({ live: true, path: 'D:\\proj' }).kind, 'open-folder')
assert.equal(decideOpenIde({ live: true, path: 'D:\\other' }).kind, 'open-folder')
assert.equal(decideOpenIde({ live: true, path: 'D:\\other' }).path, 'D:\\other')

assert.equal(isEnsureOnlyFocus({ live: true, kind: 'focus', forceFocus: false }), true)
assert.equal(isEnsureOnlyFocus({ live: true, kind: 'focus', forceFocus: true }), false)
assert.equal(isEnsureOnlyFocus({ live: false, kind: 'focus', forceFocus: false }), false)
assert.equal(isEnsureOnlyFocus({ live: true, kind: 'cold', forceFocus: false }), false)

console.log('OK open-ide decide: cold / focus / open-folder + ensure-only (no folder cache)')
