/**
 * Settings adaptation audit for DSH-IDE.
 *
 * The DSH Settings portal is adopted into an editor tab with a 720px minimum
 * reading width; a narrower editor must scroll inside the host, not clip or
 * widen the document. This probe switches every settings section at several
 * widths and reports host/content/document geometry.
 *
 * Resizes the real Electron window via Browser.setWindowBounds — never
 * Emulation.setDeviceMetricsOverride (viewport-only fakes miss workbench layout).
 *
 * "Plugins" is deliberately excluded: in official DSH it closes Settings and
 * opens the separate Plugins page, so it is a page transition, not a section.
 *
 * Usage: node scripts/dsh-settings-audit.mjs --port 9229
 * The IDE must be started with --remote-debugging-port=9229 and DSH Settings
 * must be open (Ctrl/Cmd+Shift+J). Exit code 1 means at least one failure.
 */
import { connectCdp, setWorkbenchWindowSize } from './dsh-cdp-window.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
	const index = args.indexOf(`--${name}`)
	return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9229')

const session = await connectCdp(port)
const send = (method, params = {}) => session.page.send(method, params)
const evaluate = async (expression, timeoutMs = 12000) => {
	const result = await Promise.race([
		send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
		new Promise(resolve => setTimeout(() => resolve(undefined), timeoutMs)),
	])
	if (result === undefined) throw new Error('renderer evaluation timed out')
	if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text ?? 'evaluation failed')
	return result.result?.result?.value
}

const SECTIONS = ['Account', 'General', 'Models', 'Agent presets', 'Skills', 'Remote connection', 'Archived sessions', 'Browser']
const WIDTHS = [600, 900, 1400]

let failures = 0
for (const width of WIDTHS) {
	await setWorkbenchWindowSize(session, width, 860)
	await new Promise(resolve => setTimeout(resolve, 900))
	for (const section of SECTIONS) {
		const clicked = await evaluate(`(async () => {
			const button = [...document.querySelectorAll('.dsh-settings-editor button')].find(b => (b.textContent || '').trim() === ${JSON.stringify(section)});
			if (!button) return 'missing';
			button.click();
			await new Promise(resolve => setTimeout(resolve, 700));
			return 'ok';
		})()`)
		if (clicked !== 'ok') {
			failures++
			console.log(`FAIL  ${section} @ ${width} (${clicked})`)
			continue
		}
		const measured = await evaluate(`(() => {
			const settings = document.querySelector('.dsh-settings-editor');
			if (!settings) return null;
			const host = settings.querySelector('.dsh-settings-editor-host');
			const content = host?.firstElementChild;
			return {
				hostW: host?.clientWidth ?? 0,
				hostScroll: host?.scrollWidth ?? 0,
				contentW: content ? Math.round(content.getBoundingClientRect().width) : 0,
				docScroll: document.documentElement.scrollWidth,
				inner: innerWidth,
			};
		})()`)
		if (!measured) {
			failures++
			console.log(`FAIL  ${section} @ ${width} (settings disappeared)`)
			continue
		}
		const ok = measured.hostScroll >= 720 && measured.contentW <= measured.hostScroll + 2 && measured.docScroll <= measured.inner + 1
		if (!ok) failures++
		console.log(`${ok ? 'ok   ' : 'FAIL '} ${section} @ ${width}px host=${measured.hostW}/${measured.hostScroll} content=${measured.contentW} doc=${measured.docScroll}`)
	}
}
console.log(failures === 0 ? '\nall settings sections clean' : `\n${failures} failures`)
await session.close()
process.exit(failures === 0 ? 0 : 1)
