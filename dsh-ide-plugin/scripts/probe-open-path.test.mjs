#!/usr/bin/env node
/**
 * Unit checks for launch body parsing (no Host required).
 */
import assert from 'node:assert/strict'
import { parseOpenBody } from '../lib/open-path.mjs'

assert.deepEqual(parseOpenBody('{}'), { app: 'dsh-ide', path: '' })
assert.deepEqual(parseOpenBody('{"app":"dsh-ide"}'), { app: 'dsh-ide', path: '' })
assert.deepEqual(parseOpenBody('{"app":"dsh-ide","path":"D:\\\\w"}'), { app: 'dsh-ide', path: 'D:\\w' })
assert.deepEqual(parseOpenBody('{"app":"other","path":"/tmp/w"}'), { app: 'other', path: '/tmp/w' })
assert.equal(parseOpenBody('not-json'), null)
assert.equal(parseOpenBody('null'), null)
// Legacy `workspace` is no longer accepted — wire is `{ app, path }` only.
assert.deepEqual(parseOpenBody('{"workspace":"/tmp/w"}'), { app: 'dsh-ide', path: '' })
console.log('OK parseOpenBody focus-only + path')
