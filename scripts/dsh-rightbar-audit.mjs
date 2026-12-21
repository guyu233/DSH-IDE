/**
 * Rightbar editor-tab audit for DSH-IDE (LY-5 / LY-6 / LY-8; rebuilt 2026-12-21).
 *
 * The official DSH `rightbar` is hosted as Workbench editor tabs, one per tool
 * kind (`dsh-sidebar://rightbar/<kind>`). This audit drives the real DSH-side tab
 * bridge (`__DSH_IDE_CANVAS__.rightbarTabs`) and checks the frozen model:
 *   open / singleton (reveal) / multi-kind / switch / close = close the kind /
 *   park (canvas stays mounted in the zero-box container, subtree never dies) /
 *   re-open keeps the panel alive / panel header draws no fullscreen or collapse
 *   button / no nested dockkit strip / canvas fits its editor host.
 *
 * Usage: node scripts/dsh-rightbar-audit.mjs --port 9229 [--window-pid <pid>]
 *   --widths 900,1400   window widths to sweep (default 900,1400)
 *   --heights 600       optional height axis (G14)
 * Exit code 1 means at least one check failed; opening no kind at all also fails
 * (a vacuous pass must never be reported).
 */
import { connectCdp, setWorkbenchWindowSize, widthReached } from './dsh-cdp-window.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
	const index = args.indexOf('--' + name)
	return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const port = option('port', '9229')
const windowPid = option('window-pid', undefined)
if (windowPid !== undefined) process.env.AUDIT_WINDOW_PID = windowPid
const widthsArg = option('widths', '')
const WIDTHS = widthsArg ? widthsArg.split(',').map(v => Number(v.trim())).filter(Number.isFinite) : [900, 1400]
const heightsArg = option('heights', '')
const HEIGHTS = heightsArg ? heightsArg.split(',').map(v => Number(v.trim())).filter(Number.isFinite) : []
// TF-4 (tool-surface fusion): in the IDE shell the DSH rightbar keeps only guide and
// compaction-summary (review kinds stay on the DSH side); files/terminal/browser/text are
// removed in the IDE shell and must NOT appear. The audit opens guide + compaction-summary,
// and also asserts the four removed kinds are absent from the bridge kind registry and that
// opening them is a no-op.
const REQUIRED_KINDS = ['guide', 'compaction-summary']
const OPTIONAL_KINDS = []
const REMOVED_KINDS = ['files', 'terminal', 'browser', 'text']

const session = await connectCdp(port)
const send = (method, params = {}) => session.page.send(method, params)
const evaluate = async (expression, timeoutMs = 20000) => {
	const result = await Promise.race([
		send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
		new Promise(resolve => setTimeout(() => resolve(undefined), timeoutMs)),
	])
	if (result === undefined) throw new Error('renderer evaluation timed out')
	if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text ?? 'evaluation failed')
	return result.result?.result?.value
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

let failures = 0
const rows = [];
const fail = (label, why) => { failures++; console.log('FAIL  ' + label + '  (' + why + ')') }
const ok = label => console.log('ok    ' + label)

const HELPERS = "(() => {\n\tif (globalThis.__dshAuditRightbar) return 'ok';\n\tconst bridge = () => globalThis.__DSH_IDE_CANVAS__;\n\tconst kindsOf = () => { const b = bridge(); return b && b.rightbarTabs ? b.rightbarTabs.kinds.map(e => ({ kind: e.kind, title: e.title })) : [] }\n\tconst canvases = () => [...document.querySelectorAll('.dsh-rightbar-canvas')]\n\tconst parked = () => canvases().filter(c => c.closest('[data-dsh-rightbar-park]') !== null).length\n\tconst activeCanvas = () => document.querySelector('.editor-group-container.active .dsh-rightbar-canvas') || document.querySelector('.part.editor .dsh-rightbar-canvas') || null\n\tconst tabs = () => [...document.querySelectorAll('.part.editor .tabs-container .tab')]\n\tconst labelOf = tab => ((tab.querySelector('.tab-label') || tab).textContent || '').trim()\n\tconst tabFor = kind => {\n\t\tconst entry = kindsOf().find(c => c.kind === kind)\n\t\tif (!entry) return null\n\t\treturn tabs().find(tab => labelOf(tab) === entry.title) || null\n\t}\n\tconst countFor = kind => {\n\t\tconst entry = kindsOf().find(c => c.kind === kind)\n\t\tif (!entry) return -1\n\t\treturn tabs().filter(tab => labelOf(tab) === entry.title).length\n\t}\n\tconst clickTab = kind => {\n\t\tconst tab = tabFor(kind)\n\t\tif (!tab) return 'no-tab'\n\t\tconst target = tab.querySelector('.tab-label') || tab\n\t\ttarget.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))\n\t\ttab.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }))\n\t\ttarget.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true }))\n\t\treturn 'ok'\n\t}\n\t// VS Code closes an editor tab on middle-click; the hover-only close action is\n\t// unreachable from a page script without synthesising hover first.\n\tconst closeTab = kind => {\n\t\tconst tab = tabFor(kind)\n\t\tif (!tab) return 'no-tab'\n\t\ttab.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }))\n\t\treturn 'ok'\n\t}\n\tconst measure = () => {\n\t\tconst canvas = activeCanvas()\n\t\tif (!canvas) return null\n\t\tconst host = canvas.closest('.dsh-sidebar-editor-host')\n\t\tif (!host) return null\n\t\tconst box = host.getBoundingClientRect()\n\t\tconst clippedByAncestor = element => {\n\t\t\tfor (let parent = element.parentElement; parent !== null && parent !== host; parent = parent.parentElement) {\n\t\t\t\tif (['hidden', 'clip', 'auto', 'scroll'].includes(getComputedStyle(parent).overflowX) && parent.getBoundingClientRect().right <= box.right + 1) return true\n\t\t\t}\n\t\t\treturn false\n\t\t}\n\t\tconst clipped = [...host.querySelectorAll('*')].filter(element => {\n\t\t\tconst style = getComputedStyle(element)\n\t\t\tif (style.visibility === 'hidden' || style.display === 'none') return false\n\t\t\tconst rect = element.getBoundingClientRect()\n\t\t\tif (rect.width === 0 || rect.height === 0) return false\n\t\t\tif (rect.right <= box.right + 1) return false\n\t\t\treturn !clippedByAncestor(element)\n\t\t}).slice(0, 6).map(element => ({ tag: element.tagName, className: String(element.className).slice(0, 40), right: Math.round(element.getBoundingClientRect().right) }))\n\t\tconst panel = canvas.querySelector('[data-sidebar-right-session][data-sidebar-right-open]')\n\t\tconst strip = canvas.querySelector('[data-dockkit-strip]')\n\t\treturn {\n\t\t\tinner: innerWidth,\n\t\t\tdocScroll: document.documentElement.scrollWidth,\n\t\t\thostW: host.clientWidth,\n\t\t\thostH: host.clientHeight,\n\t\t\thostScrollW: host.scrollWidth,\n\t\t\tcanvasCount: canvases().length,\n\t\t\tparkedCount: parked(),\n\t\t\ttabCount: tabs().length,\n\t\t\tpanelW: panel ? Math.round(panel.getBoundingClientRect().width) : 0,\n\t\t\tpanelVisible: panel ? getComputedStyle(panel).visibility !== 'hidden' && panel.getBoundingClientRect().width > 0 : false,\n\t\t\tstripPresent: strip !== null && getComputedStyle(strip).display !== 'none',\n\t\t\tmodeButtons: canvas.querySelectorAll('[data-sidebar-right-mode]').length,\n\t\t\tcollapseButtons: canvas.querySelectorAll('[data-sidebar-right-toggle]').length,\n\t\t\tclipped,\n\t\t}\n\t}\n\tglobalThis.__dshAuditRightbar = { kindsOf, canvases, parked, activeCanvas, tabs, tabFor, countFor, clickTab, closeTab, measure }\n\treturn 'ok'\n})()"

const OPEN = "(async kind => {\n\tconst b = globalThis.__DSH_IDE_CANVAS__\n\tif (!b || !b.rightbarTabs) return 'no-bridge'\n\tb.rightbarTabs.open(kind)\n\tfor (let attempt = 0; attempt < 60; attempt++) {\n\t\tawait new Promise(resolve => setTimeout(resolve, 100))\n\t\tconst state = globalThis.__dshAuditRightbar\n\t\tconst canvas = state.activeCanvas()\n\t\tconst host = canvas && canvas.closest('.dsh-sidebar-editor-host')\n\t\tif (canvas && host && host.getBoundingClientRect().width > 0) return 'ok'\n\t}\n\treturn globalThis.__dshAuditRightbar.canvases().length === 0 ? 'no-canvas' : 'canvas-without-host'\n})"

const bridge = await evaluate([
	'(() => {',
	'  const value = globalThis.__DSH_IDE_CANVAS__',
	'  return {',
	'    canvas: !!(value && value.rightbar),',
	'    tabs: !!(value && value.rightbarTabs),',
	'    park: document.querySelector(\'[data-dsh-rightbar-park]\') !== null,',
	'  }',
	'})()',
].join('\n'))
console.log('DSH rightbar audit  port=' + port + '  windowPid=' + (process.env.AUDIT_WINDOW_PID || 'none'))
if (!bridge.canvas || !bridge.tabs) {
	fail('bridge', bridge.canvas ? 'no rightbarTabs (DSH tab bridge not published)' : 'no rightbar canvas registered')
	console.log('\n1 failures')
	await session.close()
	process.exit(1)
}
await evaluate(HELPERS)

// TF-4: removed kinds must not be registered or openable in the IDE shell.
for (const kind of REMOVED_KINDS) {
	const before = await evaluate('globalThis.__dshAuditRightbar.kindsOf().map(entry => entry.kind)')
	if (before.includes(kind)) fail('removed kind present ' + kind, 'registered in IDE shell rightbar')
	else ok('removed kind absent ' + kind)
	await evaluate('globalThis.__DSH_IDE_CANVAS__.rightbarTabs.open(' + JSON.stringify(kind) + ')')
	await sleep(300)
	const after = await evaluate('globalThis.__dshAuditRightbar.kindsOf().map(entry => entry.kind)')
	if (after.includes(kind)) fail('removed kind opened ' + kind, 'open() must be a no-op in IDE shell')
	else ok('removed kind not openable ' + kind)
}
// TF-2: the compass opens the guide tab directly and never shows the GuideLauncher card.
// The compass lives in the conversation session header; audits that ran before may
// have left another conversation view selected, so select the Chat view first.
await evaluate("(() => { const b = [...document.querySelectorAll('button[role=\"tab\"]')].find(x => x.textContent.trim() === 'Chat'); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); return !!b })()")
await sleep(600)
const compass = await waitForCompass()
async function waitForCompass() {
	for (let attempt = 0; attempt < 40; attempt++) {
		const found = await evaluate("(() => { const btn = document.querySelector('[data-sidebar-right-start-launcher]'); return btn ? { found: true } : { found: false } })()")
		if (found && found.found) return found
		await sleep(250)
	}
	return { found: false }
}
if (!compass || !compass.found) {
	// The compass lives in the non-blank session header (conversation.session.header.utilities);
	// a fresh window shows the blank-session hero and renders only the header corner. The
	// click path itself is covered by probe-tool-surface-compass; here we only assert the
	// card is gone and record the skip instead of failing on the blank session.
	const card = await evaluate("document.querySelector('[data-sidebar-right-guide-launcher], .dsh-guide-launcher-card') !== null")
	if (card) fail('compass card', 'GuideLauncher card DOM present in blank session')
	else { console.log('skip  compass button (blank session: compass renders in the session header utilities after the first prompt; click path covered by probe-tool-surface-compass)'); rows.push({ step: 'compass', ok: true, skipped: 'blank-session-header' }) }
}

else {
	await evaluate("document.querySelector('[data-sidebar-right-start-launcher]').click()")
	let openedGuide = false
	for (let attempt = 0; attempt < 40; attempt++) {
		await sleep(150)
		const state = await evaluate("(() => ({ guide: globalThis.__dshAuditRightbar.kindsOf().some(e => e.kind === 'guide'), card: document.querySelector('[data-sidebar-right-guide-launcher], .dsh-guide-launcher-card') !== null }))()")
		if (state && state.guide) { openedGuide = true; if (state.card) fail('compass card', 'GuideLauncher card DOM present after compass click'); break }
	}
	if (!openedGuide) fail('compass opens guide', 'guide tab did not open after clicking the compass')
	else ok('compass opens guide tab directly (no card)')
}

let opened = 0
for (const width of WIDTHS) {
	const at = '@ ' + width + 'px'
	try {
		await setWorkbenchWindowSize(session, width, 860)
	} catch (error) {
		fail('resize ' + at, error instanceof Error ? error.message : String(error))
		continue
	}
	await sleep(400)
	const reached = await evaluate('innerWidth')
	if (!widthReached(reached, width)) fail('resize ' + at, 'inner=' + reached + ' != ' + width)

	for (const kind of [...REQUIRED_KINDS, ...OPTIONAL_KINDS]) {
		const required = REQUIRED_KINDS.includes(kind)
		const openedState = await evaluate('(' + OPEN + ')(' + JSON.stringify(kind) + ')')
		if (openedState !== 'ok') {
			if (required) fail(kind + ' open ' + at, openedState)
			else console.log('skip  ' + kind + ' open ' + at + ' (' + openedState + '; Desktop-only surface)')
			rows.push({ width, kind, step: 'open', ok: false, why: openedState, required })
			continue
		}
		opened++
		const measured = await evaluate('globalThis.__dshAuditRightbar.measure()')
		if (!measured) { fail(kind + ' measure ' + at, 'canvas disappeared'); continue }
		const why = []
		if (measured.canvasCount !== 1) why.push('canvas count ' + measured.canvasCount + ' != 1')
		if (measured.panelW <= 0) why.push('panel width 0')
		if (!measured.panelVisible) why.push('panel hidden')
		if (measured.stripPresent) why.push('nested dockkit strip painted')
		if (measured.modeButtons > 0) why.push('fullscreen button still drawn')
		if (measured.collapseButtons > 0) why.push('collapse button still drawn')
		if (measured.docScroll > measured.inner + 1) why.push('document overflow')
		if (measured.clipped.length > 0) why.push('content past host with no clipping ancestor')
		if (why.length > 0) fail(kind + ' chrome/geometry ' + at, why.join('; '))
		else ok(kind + ' chrome/geometry ' + at + ' host=' + measured.hostW + ' panel=' + measured.panelW)
		rows.push({ width, kind, step: 'open', ok: why.length === 0, why, measured })

		const again = await evaluate('(' + OPEN + ')(' + JSON.stringify(kind) + ')')
		const singles = await evaluate('globalThis.__dshAuditRightbar.countFor(' + JSON.stringify(kind) + ')')
		if (again !== 'ok') fail(kind + ' reveal ' + at, 're-open failed (' + again + ')')
		else if (singles !== 1) fail(kind + ' singleton ' + at, 'matching tabs=' + singles)
		else ok(kind + ' singleton ' + at)
	}

	const multi = await evaluate('globalThis.__dshAuditRightbar.measure()')
	const kindsNow = await evaluate('globalThis.__dshAuditRightbar.kindsOf().map(entry => entry.kind)')
	if (!multi) fail('multi-kind ' + at, 'no active canvas')
	else {
		const unique = new Set(kindsNow)
		if (multi.canvasCount !== 1) fail('multi-kind ' + at, 'canvas count ' + multi.canvasCount)
		else if (unique.size < 2) fail('multi-kind ' + at, 'only ' + unique.size + ' kind open')
		else if (multi.tabCount < unique.size) fail('multi-kind ' + at, 'tabs ' + multi.tabCount + ' < kinds ' + unique.size)
		else ok('multi-kind ' + at + ' kinds=' + unique.size + ' tabs=' + multi.tabCount)
	}

	const switchTo = REQUIRED_KINDS[1]
	const clicked = await evaluate('globalThis.__dshAuditRightbar.clickTab(' + JSON.stringify(switchTo) + ')')
	await sleep(500)
	const switched = await evaluate('(() => ({ canvas: !!globalThis.__dshAuditRightbar.activeCanvas(), count: globalThis.__dshAuditRightbar.canvases().length }))()')
	if (clicked !== 'ok') fail('switch ' + switchTo + ' ' + at, 'no tab to click (' + clicked + ')')
	else if (!switched.canvas || switched.count !== 1) fail('switch ' + switchTo + ' ' + at, 'canvas not in the active group (count=' + switched.count + ')')
	else ok('switch ' + switchTo + ' ' + at)

	const closeKind = REQUIRED_KINDS[2] !== undefined ? REQUIRED_KINDS[2] : (switchTo === 'guide' ? REQUIRED_KINDS[1] : 'guide')
	const closed = await evaluate('globalThis.__dshAuditRightbar.closeTab(' + JSON.stringify(closeKind) + ')')
	if (closed !== 'ok') fail('close ' + closeKind + ' ' + at, 'no tab to close (' + closed + ')')
	else {
		let gone = false
		for (let attempt = 0; attempt < 30; attempt++) {
			await sleep(120)
			const kinds = await evaluate('globalThis.__dshAuditRightbar.kindsOf().map(entry => entry.kind)')
			if (!kinds.includes(closeKind)) { gone = true; break }
		}
		if (!gone) fail('close ' + closeKind + ' ' + at, 'kind still open after the editor tab closed')
		else ok('close ' + closeKind + ' ' + at + ' (panel kind closed with the tab)')
	}

	const remaining = await evaluate('globalThis.__dshAuditRightbar.kindsOf().map(entry => entry.kind)')
	for (const kind of remaining) {
		await evaluate('globalThis.__dshAuditRightbar.closeTab(' + JSON.stringify(kind) + ')')
		await sleep(200)
	}
	let parked = null
	for (let attempt = 0; attempt < 40; attempt++) {
		await sleep(120)
		parked = await evaluate('(() => ({ canvasCount: globalThis.__dshAuditRightbar.canvases().length, parkedCount: globalThis.__dshAuditRightbar.parked(), kinds: globalThis.__dshAuditRightbar.kindsOf().length, tabCount: globalThis.__dshAuditRightbar.tabs().length }))()')
		if (parked && parked.kinds === 0 && parked.canvasCount === 1 && parked.parkedCount === 1) break
	}
	if (!parked) fail('park ' + at, 'no measurement')
	else {
		const why = []
		if (parked.kinds !== 0) why.push('kinds ' + parked.kinds + ' still open')
		if (parked.canvasCount !== 1) why.push('canvas count ' + parked.canvasCount + ' != 1 (subtree must stay mounted)')
		if (parked.parkedCount !== 1) why.push('canvas not in the park container (' + parked.parkedCount + ')')
		if (why.length > 0) fail('park ' + at, why.join('; '))
		else ok('park ' + at + ' (canvas parked, panel subtree kept)')
		rows.push({ width, step: 'park', ok: why.length === 0, why, ...parked })
	}

	const reopened = await evaluate('(' + OPEN + ')(\'guide\')')
	if (reopened !== 'ok') fail('reopen guide ' + at, reopened)
	else {
		const back = await evaluate('globalThis.__dshAuditRightbar.measure()')
		if (!back || back.panelW <= 0 || !back.panelVisible) fail('reopen guide ' + at, 'panel did not come back')
		else ok('reopen guide ' + at + ' (park to tab keeps the panel alive)')
	}
}

if (opened === 0) {
	failures++
	console.log('FAIL  no rightbar kind could be opened: refusing a vacuous pass')
}

if (HEIGHTS.length > 0) {
	for (const height of HEIGHTS) {
		try {
			await setWorkbenchWindowSize(session, 1400, height)
		} catch (error) {
			fail('resize height ' + height, error instanceof Error ? error.message : String(error))
			continue
		}
		await sleep(400)
		for (const kind of REQUIRED_KINDS) {
			const state = await evaluate('(' + OPEN + ')(' + JSON.stringify(kind) + ')')
			if (state !== 'ok') { fail(kind + ' height @ ' + height + 'px', state); continue }
			const overflow = await evaluate([
				'(() => {',
				'  const canvas = globalThis.__dshAuditRightbar.activeCanvas()',
				'  const host = canvas && canvas.closest(\'.dsh-sidebar-editor-host\')',
				'  if (!host) return null',
				'  const box = host.getBoundingClientRect()',
				'  let overflowBottom = 0',
				'  for (const element of host.querySelectorAll(\'*\')) {',
				'    const rect = element.getBoundingClientRect()',
				'    if (rect.height === 0 || rect.bottom <= box.bottom + 1) continue',
				'    let clipped = false',
				'    for (let parent = element.parentElement; parent !== null && parent !== host; parent = parent.parentElement) {',
				'      if ([\'hidden\', \'clip\', \'auto\', \'scroll\'].includes(getComputedStyle(parent).overflowY)) { clipped = true; break }',
				'    }',
				'    if (!clipped) overflowBottom++',
				'  }',
				'  return { overflowBottom, docOverflowH: document.documentElement.scrollHeight > innerHeight + 1 }',
				'})()',
			].join('\n'))
			if (!overflow) { fail(kind + ' height @ ' + height + 'px', 'no host'); continue }
			const okRow = overflow.overflowBottom === 0 && !overflow.docOverflowH
			if (!okRow) fail(kind + ' height @ ' + height + 'px', 'overflowBottom=' + overflow.overflowBottom + ' docOverflowH=' + overflow.docOverflowH)
			else ok(kind + ' height @ ' + height + 'px')
		}
	}
	await setWorkbenchWindowSize(session, 1400, 860)
}

console.log(failures === 0 ? '\nall rightbar tab checks clean' : '\n' + failures + ' failures')
await session.close()
const exitCode = failures === 0 ? 0 : 1
if (process.env.AUDIT_JSON_OUT) {
	const out = { port, platform: process.platform, widths: WIDTHS, requiredKinds: REQUIRED_KINDS, optionalKinds: OPTIONAL_KINDS, opened, bridge, rows, failures, exitCode }
	try { (await import('node:fs')).writeFileSync(process.env.AUDIT_JSON_OUT, JSON.stringify(out, null, 2) + '\n') } catch (error) { console.error('json out failed: ' + (error instanceof Error ? error.message : String(error))) }
}
process.exit(exitCode)
