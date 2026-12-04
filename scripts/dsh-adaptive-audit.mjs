/**
 * Adaptive-layout audit for DSH-IDE surfaces.
 *
 * Drives a CDP-attached DSH-IDE renderer at several viewport widths and reports,
 * per surface, whether content overflows its canvas or the document. A surface
 * that clips content, overlaps chrome, or pushes the document wider than the
 * window is a real defect: the DSH product must render every page at any size.
 *
 * Usage:
 *   node scripts/dsh-adaptive-audit.mjs --port 9229
 *
 * The IDE must be started with `--remote-debugging-port=9229`. The probe never
 * creates sessions and never writes to the DSH backend; switching tabs only
 * changes local view state. Exit code 1 means at least one surface failed.
 */
const args = process.argv.slice(2)
const option = (name, fallback) => {
	const index = args.indexOf(`--${name}`)
	return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9229')

const targetList = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const target = targetList.find(candidate => candidate.type === 'page' && String(candidate.url).includes('workbench'))
if (target === undefined) {
	console.error('no workbench page on CDP port', port)
	process.exit(2)
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
let nextId = 0
const pending = new Map()
ws.onmessage = event => {
	const message = JSON.parse(event.data)
	if (message.id !== undefined && pending.has(message.id)) {
		pending.get(message.id)(message)
		pending.delete(message.id)
	}
}
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
const send = (method, params = {}) => new Promise(resolve => {
	const id = ++nextId
	pending.set(id, resolve)
	ws.send(JSON.stringify({ id, method, params }))
})
const evaluate = async (expression, timeoutMs = 15000) => {
	const result = await Promise.race([
		send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
		new Promise(resolve => setTimeout(() => resolve(undefined), timeoutMs)),
	])
	if (result === undefined) {
		throw new Error('renderer evaluation timed out (window busy or closed)')
	}
	if (result.result?.exceptionDetails) {
		throw new Error(result.result.exceptionDetails.text ?? 'evaluation failed')
	}
	return result.result?.result?.value
}

/** One measurement pass for the current viewport. */
const MEASURE = `(() => {
	const canvas = document.querySelector('[data-dsh-canvas="main"]');
	const sidebar = document.querySelector('[data-dsh-canvas="sidebar"]');
	const scope = canvas ?? document.body;
	const box = scope.getBoundingClientRect();
	// A wide inline box is only a defect when nothing between it and the canvas
	// clips it. DSH truncates with overflow:hidden + ellipsis, which is intended.
	const clippedByAncestor = element => {
		for (let parent = element.parentElement; parent !== null && parent !== scope; parent = parent.parentElement) {
			const parentStyle = getComputedStyle(parent);
			if (parentStyle.overflowX === 'hidden' || parentStyle.overflowX === 'clip' || parentStyle.overflowX === 'auto' || parentStyle.overflowX === 'scroll') {
				const parentRect = parent.getBoundingClientRect();
				if (parentRect.right <= box.right + 1) return true;
			}
		}
		return false;
	};
	const clipped = [...scope.querySelectorAll('*')].filter(element => {
		const style = getComputedStyle(element);
		if (style.visibility === 'hidden' || style.display === 'none') return false;
		const rect = element.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) return false;
		if (rect.right <= box.right + 1) return false;
		return !clippedByAncestor(element);
	}).slice(0, 8).map(element => ({
		tag: element.tagName,
		className: String(element.className).slice(0, 48),
		right: Math.round(element.getBoundingClientRect().right),
		width: Math.round(element.getBoundingClientRect().width),
	}));
	return {
		width: innerWidth,
		documentScrollWidth: document.documentElement.scrollWidth,
		canvasWidth: canvas ? canvas.clientWidth : null,
		canvasScrollWidth: canvas ? canvas.scrollWidth : null,
		sidebarWidth: sidebar ? sidebar.clientWidth : null,
		clipped,
	};
})()`

const SURFACES = ['Chat', 'Trajectory', 'Context']
const WIDTHS = [600, 720, 900, 1100, 1400, 1920]

/** Wait until the canvas geometry stops changing (sash/part animation settles). */
const settle = async () => {
	let previous = ''
	for (let attempt = 0; attempt < 20; attempt++) {
		await new Promise(resolve => setTimeout(resolve, 150))
		const current = await evaluate(`(() => {
			const canvas = document.querySelector('[data-dsh-canvas="main"]');
			const aux = document.querySelector('.part.auxiliarybar');
			if (!canvas || !aux) return 'pending';
			return [canvas.clientWidth, canvas.scrollWidth, Math.round(aux.getBoundingClientRect().width)].join(':');
		})()`)
		if (current !== 'pending' && current === previous) {
			return
		}
		previous = current
	}
}

const results = []
for (const width of WIDTHS) {
	await send('Emulation.setDeviceMetricsOverride', { width, height: 860, deviceScaleFactor: 1, mobile: false })
	await settle()
	for (const surface of SURFACES) {
		const switched = await evaluate(`(async () => {
			const find = () => [...document.querySelectorAll('button[role="tab"]')]
				.find(button => button.textContent.trim() === ${JSON.stringify(surface)});
			let tab = find();
			if (!tab) {
				// Narrow rows fold tabs into "More conversation views".
				const more = document.querySelector('[aria-label="More conversation views"]');
				if (more) {
					more.click();
					for (let attempt = 0; attempt < 12; attempt++) {
						await new Promise(resolve => setTimeout(resolve, 150));
						const item = [...document.querySelectorAll('[role="menuitem"]')]
							.find(entry => entry.textContent.trim() === ${JSON.stringify(surface)});
						if (item) {
							item.click();
							return 'ok';
						}
					}
				}
				return 'missing';
			}
			if (tab.getAttribute('aria-selected') !== 'true') tab.click();
			return 'ok';
		})()`)
		if (switched !== 'ok') {
			results.push({ width, surface, status: switched })
			continue
		}
		await settle()
		const measured = await evaluate(MEASURE)
		const documentOverflow = measured.documentScrollWidth > measured.width + 1
		const canvasOverflow = measured.canvasScrollWidth !== null && measured.canvasWidth !== null
			&& measured.canvasScrollWidth > measured.canvasWidth + 1
		results.push({
			width,
			surface,
			status: documentOverflow || canvasOverflow || measured.clipped.length > 0 ? 'fail' : 'ok',
			documentOverflow,
			canvasOverflow,
			clipped: measured.clipped,
		})
	}
}
await send('Emulation.clearDeviceMetricsOverride')

let failures = 0
for (const row of results) {
	if (row.status === 'ok') {
		console.log(`ok    ${row.surface} @ ${row.width}px`)
		continue
	}
	failures++
	console.log(`FAIL  ${row.surface} @ ${row.width}px (${row.status})`)
	if (row.documentOverflow) console.log('        document wider than window')
	if (row.canvasOverflow) console.log('        canvas scrolls horizontally')
	for (const element of row.clipped ?? []) {
		console.log(`        ${element.tag} .${element.className} right=${element.right} width=${element.width}`)
	}
}
console.log(failures === 0 ? `\nall ${results.length} surface/width pairs clean` : `\n${failures}/${results.length} failed`)
ws.close()
process.exit(failures === 0 ? 0 : 1)
