/**
 * Settings adaptation audit for DSH-IDE.
 *
 * The DSH Settings portal is adopted into an editor tab with a 720px minimum
 * reading width; a narrower editor must scroll inside the host, not clip or
 * widen the document. This probe switches each real settings section at several
 * widths and reports host/content/document geometry.
 *
 * Resize uses the shared helper (CDP first; Windows -32601 native fallback only
 * with an explicit owned AUDIT_WINDOW_PID). "Plugins" is a page transition, not
 * a section, and is excluded. The measured sections are the ones the shipped
 * client actually renders: General, Models, Agent presets, Remote connection.
 *
 * Usage: node scripts/dsh-settings-audit.mjs --port 9229 [--window-pid <pid>]
 *   --window-pid / env AUDIT_WINDOW_PID: explicit own isolated IDE pid, required
 *   only for the Windows native fallback (when CDP window API is -32601).
 * The IDE must be started with --remote-debugging-port=<port> and DSH Settings
 * must be open (Ctrl/Cmd+Shift+J). Exit code 1 means at least one failure.
 */
import { connectCdp, setWorkbenchWindowSize, widthReached } from './dsh-cdp-window.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
	const index = args.indexOf('--' + name)
	return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9229')
const windowPid = option('window-pid', undefined)
if (windowPid !== undefined) {
	process.env.AUDIT_WINDOW_PID = windowPid
}

// Diagnostic-only hooks for negative verification (default off; they force a
// FAILURE, they never silence an error): prove wrong-selector and empty-section
// inputs are rejected.
const FORCE_WRONG_SELECTOR = process.env.AUDIT_FORCE_WRONG_SELECTOR === '1'
const FORCE_EMPTY_SECTIONS = process.env.AUDIT_FORCE_EMPTY_SECTIONS === '1'

// The four sections the current shipped client renders and that must not be empty.
const SECTIONS = ['General', 'Models', 'Agent presets', 'Remote connection']
const widthsArg = option('widths', '')
const WIDTHS = widthsArg ? widthsArg.split(',').map(value => Number(value.trim())).filter(Number.isFinite) : [600, 900, 1400]
// G14 height axis: the settings editor must fit its tab box and keep section
// navigation reachable at short window heights. Default off (width gate stays).
const heightsArg = option('heights', '')
const HEIGHTS = heightsArg ? heightsArg.split(',').map(value => Number(value.trim())).filter(Number.isFinite) : []
const MIN_READING_WIDTH = 720

const session = await connectCdp(port, { requireSelector: '.dsh-settings-editor' })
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

const MEASURE = "(()=>{ const root=document.querySelector('.dsh-settings-editor'); if(!root) return null; const host=root.querySelector('.dsh-settings-editor-host'); const first=host?host.firstElementChild:null; const grand=first?first.firstElementChild:null; return { hostW: host?host.clientWidth:0, hostScroll: host?host.scrollWidth:0, hostCH: host?host.clientHeight:0, hostSH: host?host.scrollHeight:0, firstW: first?Math.round(first.getBoundingClientRect().width):0, grandW: grand?Math.round(grand.getBoundingClientRect().width):0, docScroll: document.documentElement.scrollWidth, inner: innerWidth }; })()"
const clickFor = section => "(async () => { const button = [...document.querySelectorAll('.dsh-settings-editor button')].find(b => (b.textContent || '').trim() === " + JSON.stringify(section) + "); if (!button) return 'missing'; button.click(); await new Promise(resolve => setTimeout(resolve, 650)); return 'ok'; })()"

let failures = 0
const rows = []
console.log('DSH settings audit  port=' + port + '  windowPid=' + (process.env.AUDIT_WINDOW_PID || 'none') + '  platform=' + process.platform)

for (const width of WIDTHS) {
	try {
		await setWorkbenchWindowSize(session, width, 860)
	} catch (error) {
		failures++
		console.log('FAIL  resize @ ' + width + 'px: ' + (error instanceof Error ? error.message : String(error)))
		rows.push({ width, error: String(error) })
		continue
	}
	await new Promise(resolve => setTimeout(resolve, 500))
	const activeSections = FORCE_EMPTY_SECTIONS ? [] : SECTIONS
	for (const section of activeSections) {
		const clicked = await evaluate(clickFor(section))
		if (clicked !== 'ok') {
			failures++
			console.log('FAIL  ' + section + ' @ ' + width + ' (missing)')
			rows.push({ width, section, ok: false, why: 'missing' })
			continue
		}
		const measured = await evaluate(MEASURE)
		if (!measured) {
			failures++
			console.log('FAIL  ' + section + ' @ ' + width + ' (settings disappeared)')
			rows.push({ width, section, ok: false, why: 'settings disappeared' })
			continue
		}
		const contentW = FORCE_WRONG_SELECTOR ? measured.firstW : measured.grandW
		const internalScroll = measured.hostScroll > measured.hostW
		const docOverflow = measured.docScroll > measured.inner + 1
		const why = []
				// Windows chrome takes a few pixels: MoveWindow sets the outer frame, so
				// innerWidth lands just under the requested width. Accept that delta.
				const widthReached = Math.abs(measured.inner - width) <= 2
					|| (measured.inner <= width && measured.inner >= width - 40)
				if (!widthReached) why.push('resize not reached (inner=' + measured.inner + ' != ' + width + ')')
		if (!(contentW > 0)) why.push('contentW=0 (empty/wrong selector)')
		if (!(contentW <= measured.hostScroll + 2)) why.push('content overflow > host.scrollWidth')
		if (!(measured.hostScroll >= MIN_READING_WIDTH)) why.push('host.scrollWidth < 720 (no internal scroll capacity)')
		if (docOverflow) why.push('document overflow')
		const ok = why.length === 0
		if (!ok) failures++
		console.log((ok ? 'ok    ' : 'FAIL  ') + section + ' @ ' + width + 'px host=' + measured.hostW + '/' + measured.hostScroll + ' content=' + contentW + ' first=' + measured.firstW + ' doc=' + measured.docScroll + '/' + measured.inner + ' internalScroll=' + internalScroll + (ok ? '' : '  (' + why.join('; ') + ')'))
		rows.push({ width, section, ok, contentW, firstW: measured.firstW, hostW: measured.hostW, hostScroll: measured.hostScroll, hostCH: measured.hostCH, hostSH: measured.hostSH, docScroll: measured.docScroll, inner: measured.inner, internalScroll, docOverflow })
	}
}

if (FORCE_EMPTY_SECTIONS) {
	// 0 sections discovered must never be a pass.
	failures++
	console.log('FAIL  empty-sections: discovered 0 sections, expected ' + SECTIONS.length + ' (core sections must render)')
}

// --- height axis (optional) ---
if (HEIGHTS.length > 0) {
	const HEIGHT_MEASURE = "(()=>{ const root=document.querySelector('.dsh-settings-editor'); if(!root) return null; const host=root.querySelector('.dsh-settings-editor-host')||root; const box=host.getBoundingClientRect(); let over=0; for(const el of host.querySelectorAll('*')){const r=el.getBoundingClientRect(); if(r.height>0&&r.bottom>box.bottom+1){let p=el.parentElement,ok=false;while(p&&p!==host){const st=getComputedStyle(p);if(['hidden','clip','auto','scroll'].includes(st.overflowY)){ok=true;break}p=p.parentElement}if(!ok)over++}} const nav=[...root.querySelectorAll('button')].find(b=>(b.textContent||'').trim()==='General'); const nr=nav&&nav.getBoundingClientRect(); return { innerH: innerHeight, overflowBottom: over, docOverflowH: document.documentElement.scrollHeight>innerHeight+1, navReachable: !!(nr&&nr.height>0&&nr.top>=0&&nr.bottom<=innerHeight) }; })()"
	for (const height of HEIGHTS) {
		try {
			await setWorkbenchWindowSize(session, 1400, height)
		} catch (error) {
			failures++
			console.log('FAIL  settings height @ ' + height + 'px: ' + (error instanceof Error ? error.message : String(error)))
			continue
		}
		await new Promise(resolve => setTimeout(resolve, 500))
		const m = await evaluate(HEIGHT_MEASURE)
		if (!m) { failures++; console.log('FAIL  settings height @ ' + height + 'px (settings disappeared)'); continue }
		const ok = m.overflowBottom === 0 && !m.docOverflowH && m.navReachable
		if (!ok) failures++
		console.log((ok ? 'ok    ' : 'FAIL  ') + 'settings height @ ' + height + 'px overflowBottom=' + m.overflowBottom + ' docOverflowH=' + m.docOverflowH + ' navReachable=' + m.navReachable)
	}
	await setWorkbenchWindowSize(session, 1400, 860)
}

console.log(failures === 0 ? '\nall core settings sections clean' : '\n' + failures + ' failures')
await session.close()
const exitCode = failures === 0 ? 0 : 1
if (process.env.AUDIT_JSON_OUT) {
	const out = { port, platform: process.platform, windowPid: process.env.AUDIT_WINDOW_PID || null, widths: WIDTHS, sections: SECTIONS, forceWrongSelector: FORCE_WRONG_SELECTOR, forceEmptySections: FORCE_EMPTY_SECTIONS, rows, failures, exitCode }
	try { (await import('node:fs')).writeFileSync(process.env.AUDIT_JSON_OUT, JSON.stringify(out, null, 2) + '\n') } catch (error) { console.error('json out failed: ' + (error instanceof Error ? error.message : String(error))) }
}
process.exit(exitCode)
