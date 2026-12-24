/**
 * Native Workbench browser CDP audit (TF-5/6/7, 27 §5.1).
 * Drives the real workbench.action.browser.open command through the DSH bridge bus and checks:
 *   preload bridge shape (acquire/release/onOpenRequested only, no dshDesktop leak),
 *   lease/partition rules, editor DOM + webview guest attach, same-URL reveal, second tab,
 *   openToSide split, close releases the guest DOM and its lease.
 * Usage: node scripts/dsh-browser-audit.mjs --port 9229 [--url http://<lan-ip>:<port>/a] [--url2 ...]
 *
 * Hermetic by default: the audit serves its own pages from a LAN IPv4 listener. External hosts are
 * unusable here — the navigation policy rejects loopback hosts (the DSH Host is loopback) and the
 * machine's system proxy (127.0.0.1:17897) intermittently stalls TLS handshakes to public hosts,
 * which surfaced as a guest stuck on the `about:blank#<lease>` placeholder for 25 s+ or a CDP
 * `renderer evaluation timed out`. WinINet bypass lists cover private ranges (192.168.*, 10.*,
 * 172.16-31.*), so a direct LAN listener is both policy-allowed and deterministic.
 */
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { connectCdp } from './dsh-cdp-window.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback }
const port = option('port', '9229')

const AUDIT_PAGES = {
	'/a': '<!doctype html><meta charset="utf-8"><title>dsh audit a</title><h1 id="a">audit a</h1>',
	'/b': '<!doctype html><meta charset="utf-8"><title>dsh audit b</title><h1 id="b">audit b</h1>',
	'/popup': '<!doctype html><meta charset="utf-8"><title>dsh audit popup</title><h1 id="popup">audit popup</h1>',
}
/** Prefer a private-range IPv4 (proxy-exempt); fall back to any non-internal IPv4. */
const pickLanIPv4 = () => {
	const addresses = Object.values(networkInterfaces()).flat()
		.filter(iface => iface && iface.family === 'IPv4' && !iface.internal)
		.map(iface => iface.address)
	const isPrivate = address => /^192\.168\./.test(address) || /^10\./.test(address) || /^172\.(1[6-9]|2\d|3[01])\./.test(address)
	return addresses.find(isPrivate) ?? addresses[0]
}
const lanIPv4 = pickLanIPv4()
let localBase = ''
let server
if (lanIPv4) {
	server = createServer((req, res) => {
		const pathname = new URL(req.url ?? '/', 'http://audit.invalid').pathname
		const body = AUDIT_PAGES[pathname] ?? AUDIT_PAGES['/a']
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
		res.end(body)
	})
	await new Promise((resolve, reject) => {
		server.once('error', reject)
		server.listen(0, lanIPv4, resolve)
	})
	localBase = `http://${lanIPv4}:${server.address().port}`
}
const urlA = option('url', localBase ? `${localBase}/a` : 'https://example.com/')
const urlB = option('url2', localBase ? `${localBase}/b` : 'https://example.org/')
const popupUrl = localBase ? `${localBase}/popup` : 'https://example.org/popup'
// Step 3 waits for the guest to reach the opened URL: compare against its host (port included).
const expectedHost = new URL(urlA).host
const session = await connectCdp(port)
const send = (method, params = {}) => session.page.send(method, params)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const evaluate = async (expression, timeoutMs = 30000) => {
	const result = await Promise.race([
		send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
		new Promise(r => setTimeout(() => r(undefined), timeoutMs)),
	])
	if (result === undefined) throw new Error('renderer evaluation timed out')
	if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text ?? 'evaluation failed')
	return result.result?.result?.value
}
let failures = 0
const rows = []
const fail = (label, why) => { failures++; rows.push({ label, ok: false, why }); console.log('FAIL  ' + label + '  (' + why + ')') }
const ok = label => { rows.push({ label, ok: true }); console.log('ok    ' + label) }
const run = async (id, ...cmdArgs) => evaluate('window.__DSH_IDE__.runCommand(' + JSON.stringify(id) + ', ...' + JSON.stringify(cmdArgs) + ')')
const count = () => evaluate("document.querySelectorAll('.part.editor .tabs-container .tab').length")
const waitFor = async (fn, ms = 20000, step = 250) => { const start = Date.now(); while (Date.now() - start < ms) { const v = await fn(); if (v) return v; await sleep(step) } return undefined }

try {
	// 1. preload bridge surface
	const bridge = await evaluate("(() => { const b = window.__DSH_IDE_BROWSER__; return b ? { keys: Object.keys(b).sort(), types: Object.fromEntries(Object.keys(b).map(k => [k, typeof b[k]])), dshDesktop: typeof window.dshDesktop } : null })()")
	if (!bridge) fail('preload bridge', '__DSH_IDE_BROWSER__ missing')
	else {
		const expected = ['acquire', 'onOpenRequested', 'release']
		if (JSON.stringify(bridge.keys) !== JSON.stringify(expected)) fail('preload bridge shape', JSON.stringify(bridge.keys))
		else ok('preload bridge exposes only acquire/release/onOpenRequested')
		if (bridge.dshDesktop !== 'undefined') fail('no dshDesktop leak', bridge.dshDesktop)
		else ok('dshDesktop is not exposed to the workbench renderer')
	}
	// 2. lease + partition rules
	const leases = await evaluate("(async () => { const b = window.__DSH_IDE_BROWSER__; const a = await b.acquire('audit-ws'); const c = await b.acquire('audit-ws'); const d = await b.acquire('audit-ws-2'); let rejected = false; try { await b.acquire('') } catch { rejected = true } await b.release(a.lease); await b.release(c.lease); await b.release(d.lease); return { a, c, d, rejected } })()")
	if (!leases || !leases.a || !leases.c) fail('lease acquire', JSON.stringify(leases))
	else {
		if (!/^dsh-sidebar-browser-/.test(leases.a.partition)) fail('partition naming', leases.a.partition); else ok('partition uses dsh-sidebar-browser-<uuid>')
		if (leases.a.partition !== leases.c.partition) fail('workspace partition stable', 'two acquires differ')
		else ok('one workspace identity maps to one partition')
		if (leases.a.partition === leases.d.partition) fail('partition per workspace', 'different workspaces share a partition')
		else ok('different workspace identity gets its own partition')
		if (leases.a.lease === leases.c.lease) fail('lease unique', 'duplicate lease')
		else ok('each acquire returns a unique lease')
		if (!leases.rejected) fail('empty workspace rejected', 'acquire("") resolved')
		else ok('empty workspace identity is rejected')
	}
	// 3. open first URL through the bus command
	await evaluate("window.__DSH_IDE__.runCommand('workbench.action.closeAllEditors')")
	await sleep(600)
	const opened = await run('workbench.action.browser.open', { url: urlA })
	if (!opened || opened.ok !== true) fail('browser.open command', JSON.stringify(opened))
	const first = await waitFor(async () => (await count()) === 1 ? true : undefined, 15000)
	if (!first) fail('browser editor opened', 'no .dsh-browser-editor DOM')
	else ok('workbench.action.browser.open opens a native browser editor')
	const dom = await evaluate("(() => { const root = document.querySelector('.dsh-browser-editor'); if (!root) return null; const w = root.querySelector('webview'); const input = root.querySelector('.dsh-browser-url-input'); let guestId = null, guestError = null; try { guestId = w ? w.getWebContentsId() : null } catch (e) { guestError = String(e && e.message || e).slice(0, 120) } return { hasWebview: !!w, guestAttached: typeof guestId === 'number', guestId, guestError, partition: w ? w.getAttribute('partition') || w.partition : null, src: w ? (w.getAttribute('src') || w.src) : null, input: input ? input.value : null, tools: root.querySelectorAll('.dsh-browser-tool-button').length } })()")
	if (!dom || !dom.hasWebview) fail('webview guest attached', JSON.stringify(dom))
	else if (!dom.guestAttached) fail('webview guest attached', 'webview element exists but no guest WebContents (getWebContentsId failed: ' + (dom.guestError || 'n/a') + ')')
	else {
		if (!/^dsh-sidebar-browser-/.test(dom.partition || '')) fail('webview partition', dom.partition)
		else ok('webview guest uses the workspace browser partition')
		if (!(dom.input || '').includes(expectedHost)) fail('address bar synced', dom.input)
		else ok('address bar shows the opened URL')
		if (dom.tools < 4) fail('browser toolbar', 'tool buttons=' + dom.tools)
		else ok('browser toolbar has navigation/address actions (' + dom.tools + ' buttons)')
	}
	// wait for the guest to load the target URL (src updates after did-navigate)
	const loaded = await waitFor(async () => { const s = await evaluate("(() => { try { const root = document.querySelector('.dsh-browser-editor'); if (!root) return ''; const w = root.querySelector('webview'); const src = w ? (w.getAttribute('src') || '') : ''; let api = ''; try { api = w && typeof w.getURL === 'function' ? w.getURL() : ''; } catch (e) { api = ''; } const hit = [src, api].find(v => typeof v === 'string' && v.includes(" + JSON.stringify(expectedHost) + ")); return hit || ''; } catch (e) { return 'ERR ' + (e && e.message ? e.message : e); } })()"); return typeof s === 'string' && s.includes(expectedHost) ? s : undefined }, 25000)
	if (!loaded) fail('guest navigated', 'webview src never reached the target URL')
	else ok('guest navigated to the requested URL')
	// 4. same URL reveals existing tab
	await run('workbench.action.browser.open', { url: urlA + '#section' })
	await sleep(800)
	const afterReveal = await count()
	if (afterReveal !== 1) fail('same-URL reveal', 'editor count=' + afterReveal)
	else ok('same URL (hash ignored) reveals the existing tab')
	// 5. reuseUrlFilter:false opens a second tab for the same URL
	await run('workbench.action.browser.open', { url: urlA, reuseUrlFilter: false })
	const two = await waitFor(async () => (await count()) === 2 ? true : undefined, 10000)
	if (!two) fail('reuseUrlFilter:false', 'editor count=' + (await count()))
	else ok('reuseUrlFilter:false opens a second tab for the same URL')
	// 6. openToSide splits into a second group
	await run('workbench.action.browser.open', { url: urlB, openToSide: true })
	const side = await waitFor(async () => { const n = await evaluate("(() => ({ tabs: document.querySelectorAll('.part.editor .tabs-container .tab').length, groups: document.querySelectorAll('.editor-group-container').length }))()"); return n.tabs >= 3 && n.groups >= 2 ? n : undefined }, 15000)
	if (!side) fail('openToSide', 'expected 3 tabs across 2 groups, got ' + JSON.stringify(await evaluate("(() => ({ tabs: document.querySelectorAll('.part.editor .tabs-container .tab').length, groups: document.querySelectorAll('.editor-group-container').length }))()")))
	else ok('openToSide opens the browser beside in another editor group')
	// 7. closing a tab destroys its guest DOM and releases the lease (no leftover webviews)
	await run('workbench.action.closeAllEditors')
	await sleep(800)
	const afterClose = await evaluate("(() => ({ editors: document.querySelectorAll('.dsh-browser-editor').length, webviews: document.querySelectorAll('webview').length, tabs: document.querySelectorAll('.part.editor .tabs-container .tab').length }))()")
	if (afterClose.editors !== 0 || afterClose.webviews !== 0 || afterClose.tabs !== 0) fail('close releases guests', JSON.stringify(afterClose))
	else ok('closing browser tabs removes guest DOM (no leftover webview)')
	// 8. re-acquire still works after releases
	const again = await evaluate("(async () => { const b = window.__DSH_IDE_BROWSER__; const a = await b.acquire('audit-ws'); await b.release(a.lease); return !!a.lease })()")
	if (!again) fail('bridge after close', 'acquire/release failed after closing tabs')
	else ok('bridge acquire/release still works after closing all tabs')
	// 9. TF-31: guest window.open must route through setWindowOpenHandler to a new Workbench tab.
	//    Without allowpopups on the <webview> Electron returns null before any IPC fires.
	await run('workbench.action.browser.open', { url: urlA })
	await sleep(3500)
	const popup = await evaluate(`(async () => { const w = document.querySelector('.dsh-browser-editor webview'); if (!w) return 'no-webview'; try { const r = await w.executeJavaScript('String(window.open(${JSON.stringify(popupUrl)}, "_blank"))'); return 'opened:' + r } catch (e) { return 'ERR ' + String(e.message).slice(0, 120) } })()`)
	const popupTab = await waitFor(async () => { const n = await evaluate("document.querySelectorAll('.part.editor .tabs-container .tab').length"); return n >= 2 ? n : undefined }, 10000)
	if (!popupTab) fail('guest window.open routes to a new tab', JSON.stringify({ popup, tabs: await evaluate("document.querySelectorAll('.part.editor .tabs-container .tab').length") }))
	else ok('guest window.open routes to a new Workbench browser tab')
	await run('workbench.action.closeAllEditors')
	await sleep(500)
} catch (error) {
	fail('audit exception', error instanceof Error ? error.message : String(error))
}
console.log(failures === 0 ? '\nall native browser checks clean' : '\n' + failures + ' failures')
await session.close()
server?.close()
const exitCode = failures === 0 ? 0 : 1
if (process.env.AUDIT_JSON_OUT) {
	try { (await import('node:fs')).writeFileSync(process.env.AUDIT_JSON_OUT, JSON.stringify({ port, platform: process.platform, urlA, urlB, rows, failures, exitCode }, null, 2) + '\n') } catch (error) { console.error('json out failed: ' + error.message) }
}
process.exit(exitCode)
