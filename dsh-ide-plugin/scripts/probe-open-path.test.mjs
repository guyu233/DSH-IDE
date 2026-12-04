#!/usr/bin/env node
/**
 * Unit checks for focus-only launch body parsing (no Host required).
 */
import assert from 'node:assert/strict'
import { parseOpenBody } from '../lib/open-path.mjs'

assert.deepEqual(parseOpenBody('{}'), { app: 'dsh-ide', path: '' })
assert.deepEqual(parseOpenBody('{"app":"dsh-ide"}'), { app: 'dsh-ide', path: '' })
assert.deepEqual(parseOpenBody('{"app":"dsh-ide","path":"D:\\\\w"}'), { app: 'dsh-ide', path: 'D:\\w' })
assert.deepEqual(parseOpenBody('{"workspace":"/tmp/w"}'), { app: 'dsh-ide', path: '/tmp/w' })
assert.equal(parseOpenBody('not-json'), null)
console.log('OK parseOpenBody focus-only + path')
