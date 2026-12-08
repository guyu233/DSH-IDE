/**
 * Shared CDP helpers for DSH-IDE audits: real Electron window resize.
 *
 * Emulation.setDeviceMetricsOverride only changes the page viewport metrics —
 * Electron chrome / workbench layout still follow the OS window. Adaptive and
 * settings audits must drive Browser.setWindowBounds or they false-positive.
 */
export async function connectCdp(port) {
	const targetList = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
	const target = targetList.find(candidate => candidate.type === 'page' && String(candidate.url).includes('workbench'))
	if (target === undefined) {
		throw new Error(`no workbench page on CDP port ${port}`)
	}

	let browserUrl
	try {
		const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
		browserUrl = version.webSocketDebuggerUrl
	} catch {
		browserUrl = undefined
	}

	const page = await openSocket(target.webSocketDebuggerUrl)
	const browser = browserUrl && browserUrl !== target.webSocketDebuggerUrl
		? await openSocket(browserUrl)
		: page

	return {
		target,
		page,
		browser,
		async close() {
			page.close()
			if (browser !== page) browser.close()
		},
	}
}

function openSocket(url) {
	const ws = new WebSocket(url)
	let nextId = 0
	const pending = new Map()
	ws.onmessage = event => {
		const message = JSON.parse(event.data)
		if (message.id !== undefined && pending.has(message.id)) {
			pending.get(message.id)(message)
			pending.delete(message.id)
		}
	}
	const ready = new Promise((resolve, reject) => {
		ws.onopen = resolve
		ws.onerror = reject
	})
	const send = (method, params = {}) => new Promise(resolve => {
		const id = ++nextId
		pending.set(id, resolve)
		ws.send(JSON.stringify({ id, method, params }))
	})
	return ready.then(() => ({
		send,
		close: () => ws.close(),
	}))
}

/**
 * Resize the Electron window that owns the workbench target.
 * @param {{ browser: { send: Function }, page: { send: Function }, target: { id: string } }} session
 * @param {number} width
 * @param {number} height
 */
export async function setWorkbenchWindowSize(session, width, height = 860) {
	try {
		await session.page.send('Emulation.clearDeviceMetricsOverride')
	} catch {
		/* none active */
	}

	const win = await session.browser.send('Browser.getWindowForTarget', { targetId: session.target.id })
	const windowId = win.result?.windowId
	if (windowId === undefined) {
		throw new Error('Browser.getWindowForTarget returned no windowId — cannot resize Electron window')
	}
	await session.browser.send('Browser.setWindowBounds', {
		windowId,
		bounds: { windowState: 'normal', width, height },
	})

	// Wait until the renderer reports the new innerWidth (layout chrome settles).
	for (let attempt = 0; attempt < 30; attempt++) {
		const measured = await session.page.send('Runtime.evaluate', {
			expression: 'innerWidth',
			returnByValue: true,
		})
		const inner = measured.result?.result?.value
		if (typeof inner === 'number' && Math.abs(inner - width) <= 2) return
		await new Promise(resolve => setTimeout(resolve, 100))
	}
}
