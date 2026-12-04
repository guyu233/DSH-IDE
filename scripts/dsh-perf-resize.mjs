/**
 * Drag one vertical sash in a CDP-attached DSH-IDE renderer and report the CPU
 * hot spots. Use when validating that AuxBar resizes stay cheap with a large
 * DSH transcript (the regression this probe guards: per-frame layout reads).
 *
 * Usage:
 *   node scripts/dsh-perf-resize.mjs --port 9229 --sash-x 551
 *
 * The IDE must be started with `--remote-debugging-port=9229` (the local
 * `dsh/client` debug launcher does this); no DSH session is created by the
 * probe. The full Chrome CPU profile is written to
 * `.build/dsh-perf-resize.cpuprofile`.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const args = process.argv.slice(2)
const option = (name, fallback) => {
	const index = args.indexOf(`--${name}`)
	return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9229')
const sashX = Number(option('sash-x', '0'))

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const target = targets.find(candidate => candidate.type === 'page' && String(candidate.url).includes('workbench'))
if (target === undefined) {
	console.error('no workbench page target on CDP port', port)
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

const width = (await send('Runtime.evaluate', {
	expression: 'innerWidth',
	returnByValue: true,
})).result?.result?.value ?? 1200
const dragX = sashX > 0
	? sashX
	: await send('Runtime.evaluate', {
		expression: `(() => {
			const candidates = [...document.querySelectorAll('.monaco-sash.vertical:not(.disabled)')]
				.map(sash => Math.round(sash.getBoundingClientRect().x + sash.getBoundingClientRect().width / 2))
				.filter(x => x > 60 && x < innerWidth - 60);
			return candidates.length === 0 ? 0 : candidates[Math.floor(candidates.length / 2)];
		})()`,
		returnByValue: true,
	}).then(result => result.result?.result?.value ?? 0)
if (!dragX) {
	console.error('no draggable vertical sash found; pass --sash-x')
	process.exit(2)
}

const y = 400
await send('Profiler.enable')
await send('Profiler.setSamplingInterval', { interval: 200 })
await send('Profiler.start')
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragX, y })
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dragX, y, button: 'left', clickCount: 1 })
for (let round = 0; round < 2; round++) {
	for (let step = 0; step <= 25; step++) {
		await send('Input.dispatchMouseEvent', {
			type: 'mouseMoved',
			x: dragX - 150 + Math.round(step * 300 / 25),
			y,
			button: 'left',
			buttons: 1,
		})
	}
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dragX + 150, y, button: 'left', clickCount: 1 })
const profile = (await send('Profiler.stop')).result.profile
const out = '.build/dsh-perf-resize.cpuprofile'
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(profile))

const nodes = new Map(profile.nodes.map(node => [node.id, node]))
const totals = new Map()
for (let index = 0; index < profile.samples.length; index++) {
	const node = nodes.get(profile.samples[index])
	const key = `${node.callFrame.functionName || '(anonymous)'} @ ${String(node.callFrame.url).replace(/^.*\//, '')}:${node.callFrame.lineNumber + 1}`
	totals.set(key, (totals.get(key) ?? 0) + (profile.timeDeltas[index] ?? 0))
}
console.log(`sash=${dragX} samples=${profile.samples.length} duration=${((profile.endTime - profile.startTime) / 1000).toFixed(0)}ms`)
for (const [name, microseconds] of [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
	console.log(`${(microseconds / 1000).toFixed(1)}ms  ${name}`)
}
console.log(`profile: ${out}`)
ws.close()
