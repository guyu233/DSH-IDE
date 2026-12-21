/**
 * Adaptive-layout audit for DSH-IDE surfaces.
 *
 * Drives a CDP-attached DSH-IDE renderer at several window widths and reports,
 * per surface, whether content overflows its canvas or the document. A surface
 * that clips content, overlaps chrome, or pushes the document wider than the
 * window is a real defect: the DSH product must render every page at any size.
 *
 * Resizes the real Electron window via Browser.setWindowBounds — never
 * Emulation.setDeviceMetricsOverride (that only fakes viewport metrics and
 * leaves workbench chrome at the OS window size, producing false failures).
 *
 * Usage:
 *   node scripts/dsh-adaptive-audit.mjs --port 9229
 *
 * The IDE must be started with `--remote-debugging-port=9229`. The probe never
 * creates sessions and never writes to the DSH backend; switching tabs only
 * changes local view state. Exit code 1 means at least one surface failed.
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
	// Wave 2 (WB-Q4): the DSH shell has one real host box inside the AuxBar
	// ViewPane; AppFrame lays out its own grid inside it (no main/sidebar
	// canvases any more). Measure that box; fall back to the old canvases only
	// for pre-wave-2 builds.
	const canvas = document.querySelector('.dsh-surface-host') ?? document.querySelector('[data-dsh-canvas="main"]');
	const sidebar = document.querySelector('[data-dsh-canvas="sidebar"]');
	// LY-1: inside the shell the main sidebar is the RIGHT column of the frame.
	// Read the frame's own columns (stable hooks on the in-tree AppFrame).
	const frameSidebar = document.querySelector('[data-frame-sidebar]');
	const frameCenter = document.querySelector('[data-frame-center]');
	const frameSidebarRect = frameSidebar ? frameSidebar.getBoundingClientRect() : null;
	const frameCenterRect = frameCenter ? frameCenter.getBoundingClientRect() : null;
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
		frame: frameSidebarRect === null || frameCenterRect === null ? null : {
			sidebarLeft: Math.round(frameSidebarRect.left),
			sidebarWidth: Math.round(frameSidebarRect.width),
			centerRight: Math.round(frameCenterRect.right),
			drawer: frameSidebar.closest('[data-sidebar-drawer]') !== null,
			collapsed: frameSidebar.closest('[data-sidebar-collapsed]') !== null,
		},
		clipped,
	};
})()`

// Surface tabs exist only in some DSH client generations. The current client
// renders one conversation surface with no tab row, so the audit falls back to
// measuring that surface instead of reporting every width as "missing".
const detectedTabs = await evaluate(`[...document.querySelectorAll('button[role="tab"]')].map(button => button.textContent.trim())`)
// Only measure the tabs this client actually renders. The shipped rc.4 client
// has Chat + Trajectory (Context lives behind "More conversation views"); a
// hard-coded Context entry reported "missing" at every width even though the
// surface was never offered. Unknown tab labels still get reported by the
// per-width `missing` path below.
const SURFACES = Array.isArray(detectedTabs) && detectedTabs.length > 0 ? detectedTabs : ['Conversation']
const widthsArg = option('widths', '')
const WIDTHS = widthsArg ? widthsArg.split(',').map(value => Number(value.trim())).filter(Number.isFinite) : [600, 720, 900, 1100, 1400, 1920]
// G14 height axis: the AuxBar pane must shrink with its host and keep the
// composer reachable at short window heights (not inherit a width-sized floor).
const heightsArg = option('heights', '')
const HEIGHTS = heightsArg ? heightsArg.split(',').map(value => Number(value.trim())).filter(Number.isFinite) : []

/** Wait until the canvas geometry stops changing (sash/part animation settles). */
const settle = async () => {
	let previous = ''
	for (let attempt = 0; attempt < 20; attempt++) {
		await new Promise(resolve => setTimeout(resolve, 150))
		const current = await evaluate(`(() => {
			const canvas = document.querySelector('.dsh-surface-host') ?? document.querySelector('[data-dsh-canvas="main"]');
			const aux = document.querySelector('.part.auxiliarybar');
			if (!canvas || !aux) return 'pending';
			return [canvas.clientWidth, canvas.scrollWidth, Math.round(canvas.getBoundingClientRect().height), Math.round(aux.getBoundingClientRect().width)].join(':');
		})()`)
		if (current !== 'pending' && current === previous) {
			return
		}
		previous = current
	}
}

/**
 * LY-1 / LY-4 geometry: the main sidebar is the frame's right column, the rail
 * is 56px, and a drawer takes the whole width over the centre (so the side
 * check does not apply there).
 * @param frame - the frame's measured columns, or null when the frame is absent.
 * @returns the failed check names (empty when the shape is right).
 */
function layoutChecks(frame) {
	if (frame === null) return { failures: [] }
	const failures = []
	if (!frame.drawer && frame.sidebarWidth > 0 && frame.sidebarLeft < frame.centerRight - 1) failures.push('sidebar-not-right-column')
	if (frame.collapsed && !frame.drawer && Math.abs(frame.sidebarWidth - 56) > 1) failures.push(`rail-width-${frame.sidebarWidth}`)
	return { failures }
}

const results = []
for (const width of WIDTHS) {
	await setWorkbenchWindowSize(session, width, 860)
	await settle()
	for (const surface of SURFACES) {
		if (surface === 'Conversation') {
			await settle()
			const measured = await evaluate(MEASURE)
			const documentOverflow = measured.documentScrollWidth > measured.width + 1
			const canvasOverflow = measured.canvasScrollWidth !== null && measured.canvasWidth !== null
				&& measured.canvasScrollWidth > measured.canvasWidth + 1
			const layout = layoutChecks(measured.frame)
			results.push({
				width,
				surface,
				status: documentOverflow || canvasOverflow || measured.clipped.length > 0 || layout.failures.length > 0 ? 'fail' : 'ok',
				documentOverflow,
				canvasOverflow,
				clipped: measured.clipped,
				...(layout.failures.length > 0 ? { layout: layout.failures } : {}),
			})
			continue
		}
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

// --- height axis (optional; default off to keep the documented width gate) ---
if (HEIGHTS.length > 0) {
	const HEIGHT_MEASURE = `(() => {
		const cont = document.querySelector('.part.auxiliarybar .split-view-container');
		const view = document.querySelector('.part.auxiliarybar .split-view-view.visible');
		const input = document.querySelector('[data-composer-input]');
		const ir = input && input.getBoundingClientRect();
		const cr = cont && cont.getBoundingClientRect();
		const vr = view && view.getBoundingClientRect();
		return JSON.stringify({
			inner: innerHeight,
			viewOverflows: !!(cr && vr && vr.bottom > cr.bottom + 1),
			composer: !!(input && ir.width > 0 && ir.height > 0),
			composerInsideAux: !!(ir && cr && ir.bottom <= cr.bottom + 1 && ir.top >= cr.top - 1),
			docOverflowH: document.documentElement.scrollHeight > innerHeight + 1,
		});
	})()`
	for (const height of HEIGHTS) {
		await setWorkbenchWindowSize(session, 1400, height)
		await settle()
		// Ensure the Chat surface is active so the composer is mounted; the width
		// loop above may have left Trajectory/Context selected.
		await evaluate(`(() => { const b=[...document.querySelectorAll('button[role="tab"]')].find(x=>x.textContent.trim()==='Chat'); if(b && b.getAttribute('aria-selected')!=='true') b.click(); return !!b })()`)
		await new Promise(resolve => setTimeout(resolve, 400))
		const m = JSON.parse(await evaluate(HEIGHT_MEASURE))
		// At short heights the composer must exist AND stay inside the AuxBar box.
		const ok = !m.viewOverflows && !m.docOverflowH && m.composer && m.composerInsideAux
		if (ok) {
			console.log(`ok    height @ ${height}px (composer=${m.composer})`)
		} else {
			failures++
			console.log(`FAIL  height @ ${height}px (viewOverflows=${m.viewOverflows} composer=${m.composer} composerInsideAux=${m.composerInsideAux} docOverflowH=${m.docOverflowH})`)
		}
	}
	await setWorkbenchWindowSize(session, 1400, 860)
}
const heightNote = HEIGHTS.length > 0 ? ` + ${HEIGHTS.length} height checks` : ''
console.log(failures === 0 ? `\nall ${results.length} surface/width pairs${heightNote} clean` : `\n${failures} check(s) failed`)
await session.close()
process.exit(failures === 0 ? 0 : 1)
