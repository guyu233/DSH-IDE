#!/usr/bin/env node
/**
 * Door ticket presentation: Authorization only, never ?ticket=.
 */
import assert from 'node:assert/strict'
import { presentedTicket } from '../host/door.js'

assert.equal(presentedTicket({ headers: { authorization: 'DshIde abc' }, url: '/' }), 'abc')
assert.equal(presentedTicket({ headers: {}, url: '/dsh-ide/ws?ticket=leak' }), undefined)
assert.equal(presentedTicket({ headers: { authorization: 'Bearer x' }, url: '/?ticket=leak' }), undefined)
console.log('OK presentedTicket Authorization-only')
