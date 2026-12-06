#!/usr/bin/env node
/**
 * Door open-path parse lives in Peer (L3), not Launch.
 */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseOpenBody } from '../peer/open-path.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
assert.equal(existsSync(join(root, 'launch/open-path.mjs')), false, 'launch/open-path.mjs must be deleted')
assert.equal(parseOpenBody('{}'), null, 'app is required')
assert.equal(parseOpenBody('{"workspace":"/tmp/w"}'), null, 'legacy workspace key rejected')
assert.deepEqual(parseOpenBody('{"app":"dsh-ide"}'), { app: 'dsh-ide', path: '', focus: false })
assert.deepEqual(parseOpenBody('{"app":"dsh-ide","path":"D:\\\\w"}'), { app: 'dsh-ide', path: 'D:\\w', focus: false })
assert.deepEqual(parseOpenBody('{"app":"dsh-ide","focus":true}'), { app: 'dsh-ide', path: '', focus: true })
assert.deepEqual(parseOpenBody('{"app":"other","path":"/tmp/w","focus":true}'), { app: 'other', path: '/tmp/w', focus: true })
assert.equal(parseOpenBody('not-json'), null)
assert.equal(parseOpenBody('null'), null)
console.log('OK peer open-path parse; Launch no longer owns HTTP body parse')
