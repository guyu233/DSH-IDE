#!/usr/bin/env node
/**
 * whenWebServerPort: live port / assignment trap / listening — no poll ladder.
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { whenWebServerPort } from '../src/adapters/dsh-channel/when-port.ts'

{
	let got
	const stop = whenWebServerPort({ port: 3921 }, (port) => { got = port })
	assert.equal(got, 3921)
	stop()
}

{
	let got
	const server = {}
	const stop = whenWebServerPort(server, (port) => { got = port })
	assert.equal(got, undefined)
	server.port = 4100
	assert.equal(got, 4100)
	stop()
}

{
	let got
	const server = new EventEmitter()
	const stop = whenWebServerPort(server, (port) => { got = port })
	assert.equal(got, undefined)
	server.port = 0
	server.emit('listening')
	assert.equal(got, undefined)
	server.port = 5100
	server.emit('listening')
	assert.equal(got, 5100)
	stop()
}

{
	const proxy = { port: 6200 }
	Reflect.set(proxy, Symbol.for('cordis.original'), { port: 6201 })
	let got
	whenWebServerPort(proxy, (port) => { got = port })
	assert.equal(got, 6201)
}

{
	let got
	const server = { getOrigin: () => 'http://127.0.0.1:6300' }
	const stop = whenWebServerPort(server, (port) => { got = port })
	assert.equal(got, 6300, 'live origin publishes the port when the own port is absent')
	stop()
}

console.log('OK whenWebServerPort live/trap/listening/unwrap')
