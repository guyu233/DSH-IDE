#!/usr/bin/env node
/**
 * Dump workbench DOM + console via CDP (blank-UI diagnosis).
 * Usage: node scripts/probe-ide-cdp-blank.mjs [port=9333]
 */
import { createConnection } from 'node:net'

const port = Number(process.argv[2] || 9333)
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
const page = list.find((t) => String(t.url || '').includes('workbench'))
if (!page) {
	console.error('no workbench page', list.map((t) => t.url))
	process.exit(1)
}
console.log('target', page.title)
console.log('url', page.url)

const u = new URL(page.webSocketDebuggerUrl)
const key = Buffer.from(String(Math.random())).toString('base64')
const sock = createConnection({ host: u.hostname, port: Number(u.port) })
let pre = Buffer.alloc(0)
await new Promise((resolve, reject) => {
	sock.once('error', reject)
	sock.write(
		`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
	)
	const onData = (chunk) => {
		pre = Buffer.concat([pre, chunk])
		const idx = pre.toString('binary').indexOf('\r\n\r\n')
		if (idx >= 0) {
			sock.off('data', onData)
			pre = pre.subarray(idx + 4)
			resolve()
		}
	}
	sock.on('data', onData)
})

function send(obj) {
	const data = Buffer.from(JSON.stringify(obj))
	const len = data.length
	let header
	if (len < 126) {
		header = Buffer.from([0x81, 0x80 | len])
	} else {
		header = Buffer.alloc(4)
		header[0] = 0x81
		header[1] = 0x80 | 126
		header.writeUInt16BE(len, 2)
	}
	const mask = Buffer.alloc(4)
	mask.writeUInt32BE(0x12345678, 0)
	const masked = Buffer.alloc(len)
	for (let i = 0; i < len; i++) masked[i] = data[i] ^ mask[i % 4]
	sock.write(Buffer.concat([header, mask, masked]))
}

let id = 0
const pending = new Map()
const events = []
let acc = pre
sock.on('data', (chunk) => {
	acc = Buffer.concat([acc, chunk])
	while (acc.length >= 2) {
		const opcode = acc[0] & 0x0f
		const masked = (acc[1] & 0x80) !== 0
		let payloadLen = acc[1] & 0x7f
		let offset = 2
		if (payloadLen === 126) {
			if (acc.length < 4) return
			payloadLen = acc.readUInt16BE(2)
			offset = 4
		} else if (payloadLen === 127) {
			if (acc.length < 10) return
			payloadLen = Number(acc.readBigUInt64BE(2))
			offset = 10
		}
		if (masked) {
			if (acc.length < offset + 4 + payloadLen) return
		} else if (acc.length < offset + payloadLen) {
			return
		}
		let payload
		if (masked) {
			const mask = acc.subarray(offset, offset + 4)
			offset += 4
			payload = Buffer.alloc(payloadLen)
			for (let i = 0; i < payloadLen; i++) payload[i] = acc[offset + i] ^ mask[i % 4]
			acc = acc.subarray(offset + payloadLen)
		} else {
			payload = acc.subarray(offset, offset + payloadLen)
			acc = acc.subarray(offset + payloadLen)
		}
		if (opcode !== 1) continue
		try {
			const msg = JSON.parse(payload.toString())
			if (msg.id && pending.has(msg.id)) {
				pending.get(msg.id)(msg)
				pending.delete(msg.id)
			} else if (msg.method) {
				if (
					msg.method === 'Runtime.consoleAPICalled'
					|| msg.method === 'Runtime.exceptionThrown'
					|| msg.method === 'Log.entryAdded'
				) {
					events.push(msg)
				}
			}
		} catch {
			/* ignore */
		}
	}
})

function call(method, params = {}) {
	const myId = ++id
	return new Promise((resolve) => {
		pending.set(myId, resolve)
		send({ id: myId, method, params })
		setTimeout(() => {
			if (pending.has(myId)) {
				pending.delete(myId)
				resolve({ error: 'timeout', method })
			}
		}, 10000)
	})
}

await call('Runtime.enable')
await call('Log.enable')
const evalRes = await call('Runtime.evaluate', {
	expression: `(() => {
		const parts = [...document.querySelectorAll('.part')].map(p => ({
			cls: p.className,
			w: Math.round(p.getBoundingClientRect().width),
			h: Math.round(p.getBoundingClientRect().height),
			kids: p.children.length,
			text: (p.innerText || '').replace(/\\s+/g, ' ').slice(0, 100),
		}));
		const emptyish = [...document.querySelectorAll('.content, .monaco-scrollable-element, .split-view-container, .editor-group-container, .pane-body, .dsh-canvas-host')]
			.slice(0, 40)
			.map(el => ({
				cls: String(el.className || '').slice(0, 140),
				w: Math.round(el.getBoundingClientRect().width),
				h: Math.round(el.getBoundingClientRect().height),
				kids: el.children.length,
				display: getComputedStyle(el).display,
				visibility: getComputedStyle(el).visibility,
				opacity: getComputedStyle(el).opacity,
			}));
		return {
			title: document.title,
			readyState: document.readyState,
			bodyBg: getComputedStyle(document.body).backgroundColor,
			workbench: !!document.querySelector('.monaco-workbench'),
			workbenchChildCount: document.querySelector('.monaco-workbench')?.children.length ?? 0,
			status: document.querySelector('.statusbar')?.innerText?.replace(/\\s+/g, ' ').slice(0, 240),
			activity: document.querySelector('.activitybar')?.innerText?.replace(/\\s+/g, ' ').slice(0, 120),
			parts,
			emptyish,
			portals: document.querySelectorAll('[data-document-portal]').length,
			surfaceHost: !!document.querySelector('.dsh-surface-host'),
			shellChrome: !!document.querySelector('.dsh-shell-chrome, .dsh-shell-root, [data-dsh-shell]'),
			toasts: [...document.querySelectorAll('.notification-toast')].map(n => n.innerText.slice(0, 200)),
			errorOverlays: [...document.querySelectorAll('.monaco-dialog-box, .error-dialog')].map(n => n.innerText.slice(0, 200)),
		};
	})()`,
	returnByValue: true,
	awaitPromise: true,
})

console.log('DOM', JSON.stringify(evalRes.result?.result?.value ?? evalRes, null, 2))

await new Promise((r) => setTimeout(r, 500))
console.log(
	'EVENTS',
	JSON.stringify(
		events.slice(-30).map((e) => ({
			method: e.method,
			text: e.params?.exceptionDetails?.text
				|| e.params?.entry?.text
				|| e.params?.args?.map((a) => a.value ?? a.description).join(' ')
				|| JSON.stringify(e.params).slice(0, 300),
		})),
		null,
		2,
	),
)

const exc = await call('Runtime.evaluate', {
	expression: `(() => {
		const marks = performance.getEntriesByType('mark').map(m => m.name).filter(n => /dsh|boot|workbench|error|nls/i.test(n));
		return { marks: marks.slice(0, 80), href: location.href };
	})()`,
	returnByValue: true,
})
console.log('MARKS', JSON.stringify(exc.result?.result?.value ?? exc, null, 2))

sock.end()
