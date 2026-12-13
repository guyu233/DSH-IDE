/**
 * Rightbar-tab adaptation audit for DSH-IDE.
 *
 * The DSH `rightbar` canvas is hosted by `DshSidebarEditor` as per-tool editor
 * tabs. Neither existing audit measures it: dsh-adaptive-audit.mjs only reads
 * `[data-dsh-canvas="main"]` (the AuxBar chat column) and dsh-settings-audit.mjs
 * only reads `.dsh-settings-editor`. So a tab that clips content, or a nested
 * dockkit strip that paints over IDE-owned tab chrome, ships unnoticed.
 *
 * This probe opens each tool kind as an IDE tab at several window widths and
 * reports host / content / document geometry plus two ownership invariants:
 *   - the nested dockkit tab strip must stay unmounted (the IDE owns tab
 *     chrome; `ui-sidebar-right` passes `hideStrip` when `isDshIdeShell()`),
 *   - no painted element may extend past the host without a clipping ancestor.
 *
 * Resize uses the shared helper, which drives the real Electron window.
 *
 * Usage: node scripts/dsh-rightbar-audit.mjs --port 9229 [--window-pid <pid>]
 *   --window-pid / env AUDIT_WINDOW_PID: explicit own isolated IDE pid, required
 *   only for the Windows native resize fallback.
 * The IDE must be started with --remote-debugging-port=<port>. Exit code 1 means
 * at least one kind/width pair failed. A run that opens no kind at all fails:
 * a vacuous pass must never be reported.
 */
import { connectCdp, setWorkbenchWindowSize, widthReached } from './dsh-cdp-window.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
	const index = args.indexOf(`--${name}`)
	return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9229')
const windowPid = option('window-pid', undefined)
if (windowPid !== undefined) {
	process.env.AUDIT_WINDOW_PID = windowPid
}

// Kinds the IDE may host as tabs. `files` / `browser` are contractually
// Desktop-only surfaces, so they are reported but never required.
const REQUIRED_KINDS = ['guide', 'timeline', 'session-inspector-log']
const OPTIONAL_KINDS = ['files', 'browser']
const WIDTHS = [600, 900, 1400]
// G14 height axis: rightbar tabs must fit their editor box at short heights.
const heightsArg = option('heights', '')
const HEIGHTS = heightsArg ? heightsArg.split(',').map(value => Number(value.trim())).filter(Number.isFinite) : []

const session = await connectCdp(port)
const send = (method, params = {}) => session.page.send(method, params)
const evaluate = async (expression, timeoutMs = 15000) => {
	const result = await Promise.race([
		send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
		new Promise(resolve => setTimeout(() => resolve(undefined), timeoutMs)),
	])
	if (result === undefined) throw new Error('renderer evaluation timed out')
	if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text ?? 'evaluation failed')
	return result.result?.result?.value
}

const OPEN = kind => `(async () => {
	window.dispatchEvent(new CustomEvent('dsh-ide:rightbar-open', { detail: { kind: ${JSON.stringify(kind)} } }));
	for (let attempt = 0; attempt < 20; attempt++) {
		await new Promise(resolve => setTimeout(resolve, 150));
		const host = document.querySelector('.dsh-sidebar-editor-host');
		const panel = host && host.querySelector('[data-sidebar-right-panel]');
		if (host && panel && panel.getBoundingClientRect().width > 0) return 'ok';
	}
	return document.querySelector('.dsh-sidebar-editor-host') ? 'no-panel' : 'no-host';
})()`

const MEASURE = `(() => {
	const root = document.querySelector('.dsh-sidebar-editor');
	if (!root) return null;
	const host = root.querySelector('.dsh-sidebar-editor-host');
	if (!host) return null;
	const box = host.getBoundingClientRect();
	// A wide box is only a defect when nothing between it and the host clips it.
	const clippedByAncestor = element => {
		for (let parent = element.parentElement; parent !== null && parent !== host; parent = parent.parentElement) {
			const style = getComputedStyle(parent);
			if (style.overflowX === 'hidden' || style.overflowX === 'clip' || style.overflowX === 'auto' || style.overflowX === 'scroll') {
				if (parent.getBoundingClientRect().right <= box.right + 1) return true;
			}
		}
		return false;
	};
	const clipped = [...host.querySelectorAll('*')].filter(element => {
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
	const panel = host.querySelector('[data-sidebar-right-panel]');
	const strip = host.querySelector('[data-dockkit-strip]');
	return {
		inner: innerWidth,
		docScroll: document.documentElement.scrollWidth,
		hostW: host.clientWidth,
		hostScroll: host.scrollWidth,
		hostH: host.clientHeight,
		hostScrollH: host.scrollHeight,
		panelW: panel ? Math.round(panel.getBoundingClientRect().width) : 0,
		panelVisible: panel ? getComputedStyle(panel).visibility !== 'hidden' : false,
		stripPresent: strip !== null && getComputedStyle(strip).display !== 'none',
		clipped,
	};
})()`

let failures = 0
const rows = []
let opened = 0
console.log('DSH rightbar audit  port=' + port + '  windowPid=' + (process.env.AUDIT_WINDOW_PID || 'none') + '  platform=' + process.platform)

for (const width of WIDTHS) {
	try {
		await setWorkbenchWindowSize(session, width, 860)
	} catch (error) {
		failures++
		console.log('FAIL  resize @ ' + width + 'px: ' + (error instanceof Error ? error.message : String(error)))
		rows.push({ width, error: String(error) })
		continue
	}
	for (const kind of [...REQUIRED_KINDS, ...OPTIONAL_KINDS]) {
		const required = REQUIRED_KINDS.includes(kind)
		const openedState = await evaluate(OPEN(kind))
		if (openedState !== 'ok') {
			if (required) {
				failures++
				console.log('FAIL  ' + kind + ' @ ' + width + 'px (' + openedState + ')')
			} else {
				console.log('skip  ' + kind + ' @ ' + width + 'px (' + openedState + '; Desktop-only surface)')
			}
			rows.push({ width, kind, ok: false, why: openedState, required })
			continue
		}
		opened++
		const measured = await evaluate(MEASURE)
		if (!measured) {
			failures++
			console.log('FAIL  ' + kind + ' @ ' + width + 'px (rightbar tab disappeared)')
			rows.push({ width, kind, ok: false, why: 'disappeared', required })
			continue
		}
		const why = []
		if (!widthReached(measured.inner, width)) why.push('resize not reached (inner=' + measured.inner + ' != ' + width + ')')
		if (!(measured.panelW > 0)) why.push('panel width 0')
		if (!measured.panelVisible) why.push('panel hidden')
		if (measured.stripPresent) why.push('nested dockkit strip painted (IDE owns tab chrome)')
		if (measured.docScroll > measured.inner + 1) why.push('document overflow')
		if (measured.clipped.length > 0) why.push('content past host with no clipping ancestor')
		const ok = why.length === 0
		if (!ok) failures++
		console.log((ok ? 'ok    ' : 'FAIL  ') + kind + ' @ ' + width + 'px host=' + measured.hostW + '/' + measured.hostScroll
			+ ' panel=' + measured.panelW + ' doc=' + measured.docScroll + '/' + measured.inner
			+ (ok ? '' : '  (' + why.join('; ') + ')'))
		for (const element of measured.clipped) {
			console.log('        ' + element.tag + ' .' + element.className + ' right=' + element.right + ' width=' + element.width)
		}
		rows.push({ width, kind, ok, required, ...measured })
	}
}

if (opened === 0) {
	failures++
	console.log('FAIL  no rightbar kind could be opened — refusing a vacuous pass')
}

// --- height axis (optional) ---
if (HEIGHTS.length > 0) {
	const HEIGHT_MEASURE = "(()=>{ const host=document.querySelector('.dsh-sidebar-editor-host'); if(!host) return null; const box=host.getBoundingClientRect(); let over=0; for(const el of host.querySelectorAll('*')){const r=el.getBoundingClientRect(); if(r.height>0&&r.bottom>box.bottom+1){let p=el.parentElement,ok=false;while(p&&p!==host){const st=getComputedStyle(p);if(['hidden','clip','auto','scroll'].includes(st.overflowY)){ok=true;break}p=p.parentElement}if(!ok)over++}} return { overflowBottom: over, docOverflowH: document.documentElement.scrollHeight>innerHeight+1 }; })()"
	for (const height of HEIGHTS) {
		try {
			await setWorkbenchWindowSize(session, 1400, height)
		} catch (error) {
			failures++
			console.log('FAIL  rightbar height @ ' + height + 'px: ' + (error instanceof Error ? error.message : String(error)))
			continue
		}
		await new Promise(resolve => setTimeout(resolve, 500))
		for (const kind of REQUIRED_KINDS) {
			const openedState = await evaluate(OPEN(kind))
			if (openedState !== 'ok') { failures++; console.log('FAIL  ' + kind + ' height @ ' + height + 'px (' + openedState + ')'); continue }
			const m = await evaluate(HEIGHT_MEASURE)
			if (!m) { failures++; console.log('FAIL  ' + kind + ' height @ ' + height + 'px (disappeared)'); continue }
			const ok = m.overflowBottom === 0 && !m.docOverflowH
			if (!ok) failures++
			console.log((ok ? 'ok    ' : 'FAIL  ') + kind + ' height @ ' + height + 'px overflowBottom=' + m.overflowBottom + ' docOverflowH=' + m.docOverflowH)
		}
	}
	await setWorkbenchWindowSize(session, 1400, 860)
}

console.log(failures === 0 ? '\nall rightbar tab pairs clean' : '\n' + failures + ' failures')
await session.close()
const exitCode = failures === 0 ? 0 : 1
if (process.env.AUDIT_JSON_OUT) {
	const out = { port, platform: process.platform, widths: WIDTHS, requiredKinds: REQUIRED_KINDS, optionalKinds: OPTIONAL_KINDS, opened, rows, failures, exitCode }
	try { (await import('node:fs')).writeFileSync(process.env.AUDIT_JSON_OUT, JSON.stringify(out, null, 2) + '\n') } catch (error) { console.error('json out failed: ' + (error instanceof Error ? error.message : String(error))) }
}
process.exit(exitCode)
