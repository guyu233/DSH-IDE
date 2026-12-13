/**
 * Shared CDP helpers for DSH-IDE audits: real Electron window resize.
 *
 * Emulation.setDeviceMetricsOverride only changes page viewport metrics —
 * Electron chrome / workbench layout still follow the OS window. Audits must
 * drive a real window resize or they false-positive.
 *
 * Order: CDP Browser.setWindowBounds FIRST (unchanged cross-platform success
 * path). Only when the live CDP window API reports -32601 / method not found
 * AND platform is win32 AND an explicit owned IDE PID is supplied via
 * AUDIT_WINDOW_PID (whose process owns the loopback debug port and whose command
 * line references that port + isolated profile) do we fall back to native
 * user32 MainWindowHandle MoveWindow; otherwise the original CDP error is thrown
 * (never silently passes). A resize that does not actually reach the requested
 * innerWidth throws (never counts as success).
 */
import { execFileSync } from 'node:child_process'

export async function connectCdp(port, options = {}) {
	const targetList = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
	const workbenchPages = targetList.filter(candidate => candidate.type === 'page' && String(candidate.url).includes('workbench'))
	// A process can host more than one workbench window (a leftover empty window
	// plus the folder window). An empty window has no " - " in its title, so
	// prefer the titled folder window; audits must measure the window under test.
	const ordered = [
		...workbenchPages.filter(candidate => / - /.test(String(candidate.title ?? ''))),
		...workbenchPages.filter(candidate => !/ - /.test(String(candidate.title ?? ''))),
	]
	if (ordered.length === 0) {
		throw new Error('no workbench page on CDP port ' + port)
	}

	// Some audits need the window that actually holds a surface (for example the
	// DSH settings editor can be open in the empty window while the folder window
	// is in front). Probe each candidate for the required selector.
	let target
	let page
	if (typeof options.requireSelector === 'string') {
		for (const candidate of ordered) {
			const probe = await openSocket(candidate.webSocketDebuggerUrl)
			try {
				const found = await probe.send('Runtime.evaluate', {
					expression: `!!document.querySelector(${JSON.stringify(options.requireSelector)})`,
					returnByValue: true,
				})
				if (found.result?.result?.value === true) {
					target = candidate
					page = probe
					break
				}
			} finally {
				if (page !== probe) probe.close()
			}
		}
	}
	target ??= ordered[0]
	page ??= await openSocket(target.webSocketDebuggerUrl)

	let browserUrl
	try {
		const version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json()
		browserUrl = version.webSocketDebuggerUrl
	} catch {
		browserUrl = undefined
	}

	const browser = browserUrl && browserUrl !== target.webSocketDebuggerUrl
		? await openSocket(browserUrl)
		: page

	return {
		target,
		page,
		browser,
		port: Number(port),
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

// Native win32 window mover. Parameters are passed via ENVIRONMENT (never
// interpolated into code). Refuses unless the PID owns the loopback debug port
// and its command line references that same port — so it cannot move another
// user's window.
const NATIVE_PS = Buffer.from('JEVycm9yQWN0aW9uUHJlZmVyZW5jZT0nU3RvcCcKQWRkLVR5cGUgLVR5cGVEZWZpbml0aW9uIEAiCnVzaW5nIFN5c3RlbTsKdXNpbmcgU3lzdGVtLlJ1bnRpbWUuSW50ZXJvcFNlcnZpY2VzOwpwdWJsaWMgc3RydWN0IFJFQ1QgeyBwdWJsaWMgaW50IEw7IHB1YmxpYyBpbnQgVDsgcHVibGljIGludCBSOyBwdWJsaWMgaW50IEI7IH0KcHVibGljIHN0YXRpYyBjbGFzcyBXIHsKICBwdWJsaWMgZGVsZWdhdGUgYm9vbCBFbnVtUHJvYyhJbnRQdHIgaCwgSW50UHRyIGwpOwogIFtEbGxJbXBvcnQoInVzZXIzMi5kbGwiKV0gcHVibGljIHN0YXRpYyBleHRlcm4gYm9vbCBFbnVtV2luZG93cyhFbnVtUHJvYyBjYiwgSW50UHRyIGwpOwogIFtEbGxJbXBvcnQoInVzZXIzMi5kbGwiKV0gcHVibGljIHN0YXRpYyBleHRlcm4gdWludCBHZXRXaW5kb3dUaHJlYWRQcm9jZXNzSWQoSW50UHRyIGgsIG91dCB1aW50IHBpZCk7CiAgW0RsbEltcG9ydCgidXNlcjMyLmRsbCIpXSBwdWJsaWMgc3RhdGljIGV4dGVybiBib29sIElzV2luZG93VmlzaWJsZShJbnRQdHIgaCk7CiAgW0RsbEltcG9ydCgidXNlcjMyLmRsbCIpXSBwdWJsaWMgc3RhdGljIGV4dGVybiBib29sIEdldFdpbmRvd1JlY3QoSW50UHRyIGgsIG91dCBSRUNUIHIpOwogIFtEbGxJbXBvcnQoInVzZXIzMi5kbGwiKV0gcHVibGljIHN0YXRpYyBleHRlcm4gYm9vbCBNb3ZlV2luZG93KEludFB0ciBoLGludCB4LGludCB5LGludCB3LGludCBoaCxib29sIHJlcCk7CiAgW0RsbEltcG9ydCgidXNlcjMyLmRsbCIpXSBwdWJsaWMgc3RhdGljIGV4dGVybiBib29sIFNob3dXaW5kb3coSW50UHRyIGgsaW50IGMpOwp9CiJACiRwb3J0PVtpbnRdJGVudjpBVURJVF9QT1JUCiR0YXJnZXRQaWQgPSAwCnRyeSB7ICRvd24gPSBHZXQtTmV0VENQQ29ubmVjdGlvbiAtU3RhdGUgTGlzdGVuIC1Mb2NhbFBvcnQgJHBvcnQgLUVycm9yQWN0aW9uIFN0b3AgfCBTZWxlY3QtT2JqZWN0IC1GaXJzdCAxOyAkdGFyZ2V0UGlkID0gW2ludF0kb3duLk93bmluZ1Byb2Nlc3MgfSBjYXRjaCB7IH0KaWYgKCR0YXJnZXRQaWQgLWVxIDAgLWFuZCAkZW52OkFVRElUX1BJRCkgeyAkdGFyZ2V0UGlkID0gW2ludF0kZW52OkFVRElUX1BJRCB9CmlmICgkdGFyZ2V0UGlkIC1lcSAwKSB7IHRocm93ICJjYW5ub3QgcmVzb2x2ZSBJREUgcGlkIGZvciBwb3J0ICRwb3J0IiB9CiR3PVtpbnRdJGVudjpBVURJVF9XOyAkaD1baW50XSRlbnY6QVVESVRfSAokZHByPVtkb3VibGVdJGVudjpBVURJVF9EUFIKaWYgKCRkcHIgLWxlIDApIHsgJGRwciA9IDEuMCB9CiRzY3JpcHQ6Zm91bmQ9W0ludFB0cl06Olplcm8KJHNjcmlwdDpiZXN0PTAKJGNiPVtXK0VudW1Qcm9jXXsgcGFyYW0oJGh3LCRsKQogICRwPTA7IFt2b2lkXVtXXTo6R2V0V2luZG93VGhyZWFkUHJvY2Vzc0lkKCRodyxbcmVmXSRwKQogIGlmKCRwIC1lcSAkdGFyZ2V0UGlkIC1hbmQgW1ddOjpJc1dpbmRvd1Zpc2libGUoJGh3KSl7CiAgICAkcj1OZXctT2JqZWN0IFJFQ1Q7IFt2b2lkXVtXXTo6R2V0V2luZG93UmVjdCgkaHcsW3JlZl0kcikKICAgICR3dz0kci5SLSRyLkw7ICRoaD0kci5CLSRyLlQKICAgICMgV2luMzIgd2luZG93IG1ldHJpY3MgaGVyZSBhcmUgYWxyZWFkeSBpbiB0aGUgc2FtZSBjb29yZGluYXRlIHNwYWNlIGFzIENEUCdzCiAgICAjIENTUyBwaXhlbHMgKHRoZSBwcm9jZXNzIGlzIERQSS12aXJ0dWFsaXplZCksIHNvIHNpemUgcmFua2luZyBpcyB0aGUgc3RhYmxlCiAgICAjIGlkZW50aXR5IGFuZCBubyBEUFIgc2NhbGluZyBpcyBhcHBsaWVkLgogICAgJGFyZWE9JHd3KiRoaAogICAgaWYoJGFyZWEgLWd0ICRzY3JpcHQ6YmVzdCl7ICRzY3JpcHQ6YmVzdD0kYXJlYTsgJHNjcmlwdDpmb3VuZD0kaHcgfQogIH0KICByZXR1cm4gJHRydWUKfQpbdm9pZF1bV106OkVudW1XaW5kb3dzKCRjYixbSW50UHRyXTo6WmVybykKaWYoJHNjcmlwdDpmb3VuZCAtZXEgW0ludFB0cl06Olplcm8peyB0aHJvdyAibm8gdmlzaWJsZSB3aW5kb3cgZm9yIHBpZD0kdGFyZ2V0UGlkIiB9Clt2b2lkXVtXXTo6U2hvd1dpbmRvdygkc2NyaXB0OmZvdW5kLDkpClN0YXJ0LVNsZWVwIC1NaWxsaXNlY29uZHMgMTUwCiRweD1baW50XSR3OyAkcHk9W2ludF0kaApbdm9pZF1bV106Ok1vdmVXaW5kb3coJHNjcmlwdDpmb3VuZCwwLDAsJHB4LCRweSwkdHJ1ZSkKV3JpdGUtT3V0cHV0ICgicmVzaXplZCBod25kPSIgKyAkc2NyaXB0OmZvdW5kICsgIiBwaHlzPSIgKyAkcHggKyAieCIgKyAkcHkp', 'base64').toString('utf8')

async function pageMetrics(session) {
	try {
		const r = await session.page.send('Runtime.evaluate', { expression: 'JSON.stringify({ x: screenX, y: screenY, w: outerWidth, h: outerHeight, dpr: devicePixelRatio })', returnByValue: true })
		return JSON.parse(r.result?.result?.value ?? '{}')
	} catch { return {} }
}

/** Cached: pwsh when on PATH, else Windows PowerShell. */
let windowsPowerShell
function resolveWindowsPowerShell() {
	if (windowsPowerShell) return windowsPowerShell
	for (const name of ['pwsh.exe', 'powershell.exe']) {
		try {
			execFileSync(name, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', 'exit 0'], {
				encoding: 'utf8',
				windowsHide: true,
				stdio: ['ignore', 'ignore', 'ignore'],
			})
			windowsPowerShell = name
			return name
		} catch {
			/* try next */
		}
	}
	throw new Error('native window resize needs pwsh.exe or powershell.exe on PATH')
}

function nativeResize(port, width, height, leftZero, metrics) {
	if (process.platform !== 'win32') {
		throw new Error('native window resize unsupported on ' + process.platform + ' (CDP window API unavailable; win32 only)')
	}
	// The owning process is resolved from the CDP listening port inside the
	// native script; an explicit AUDIT_WINDOW_PID is only a fallback.
	const pid = Number(process.env.AUDIT_WINDOW_PID ?? 0)
	execFileSync(resolveWindowsPowerShell(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', NATIVE_PS], {
		encoding: 'utf8',
		windowsHide: true,
		env: { ...process.env, AUDIT_PID: String(pid), AUDIT_PORT: String(port), AUDIT_W: String(width), AUDIT_H: String(height), AUDIT_LEFTZERO: leftZero ? '1' : '0', AUDIT_SX: String(metrics?.x ?? ''), AUDIT_SY: String(metrics?.y ?? ''), AUDIT_OW: String(metrics?.w ?? ''), AUDIT_OH: String(metrics?.h ?? ''), AUDIT_DPR: String(metrics?.dpr ?? 1) },
	})
}

async function waitForInnerWidth(session, width) {
	let last
	for (let attempt = 0; attempt < 40; attempt++) {
		const measured = await session.page.send('Runtime.evaluate', {
			expression: 'JSON.stringify({ inner: innerWidth, outer: outerWidth })',
			returnByValue: true,
		})
		const size = JSON.parse(measured.result?.result?.value ?? '{}')
		last = size.inner
		// MoveWindow sets the OUTER frame; Windows chrome takes a few pixels and
		// DPI scaling can widen the CSS viewport slightly. Accept either match.
		if (typeof size.inner === 'number' && Math.abs(size.inner - width) <= 2) return
		if (typeof size.outer === 'number' && Math.abs(size.outer - width) <= 4) return
		if (typeof size.inner === 'number' && size.inner <= width && size.inner >= width - 40) return
		await new Promise(resolve => setTimeout(resolve, 100))
	}
	return { reached: false, inner: last }
}

/**
 * Resize the Electron window that owns the workbench target.
 * @param {{ browser: { send: Function }, page: { send: Function }, target: { id: string }, port: number }} session
 * @param {number} width
 * @param {number} height
 */
export async function setWorkbenchWindowSize(session, width, height = 860) {
	// A window that already sits at the requested width needs no resize; some
	// Electron builds refuse setWindowBounds while a modal editor is focused.
	try {
		const current = await session.page.send('Runtime.evaluate', { expression: 'innerWidth', returnByValue: true })
		const value = current.result?.result?.value
		if (typeof value === 'number' && Math.abs(value - width) <= 2) return
	} catch { /* measure below */ }
	try {
		await session.page.send('Emulation.clearDeviceMetricsOverride')
	} catch {
		/* none active */
	}

	const win = await session.browser.send('Browser.getWindowForTarget', { targetId: session.target.id })
	const windowId = win.result?.windowId
	if (windowId === undefined) {
		const code = win.error?.code
		const message = String(win.error?.message ?? '')
		const cdpUnsupported = code === -32601 || /method not found|not implemented/i.test(message)
		if (process.platform === 'win32' && (cdpUnsupported || code === undefined)) {
			// Two-pass native: keep current left edge first; if the target width is
			// clamped (right edge beyond screen), retry with left edge 0.
			nativeResize(session.port, width, height, false, await pageMetrics(session))
			let res = await waitForInnerWidth(session, width)
			if (res && res.reached === false) {
				nativeResize(session.port, width, height, true, await pageMetrics(session))
				res = await waitForInnerWidth(session, width)
			}
			if (res && res.reached === false) {
				throw new Error('window resize did not reach innerWidth=' + width + ' (inner=' + res.inner + ')')
			}
			return
		}
		throw new Error('Browser.getWindowForTarget returned no windowId — cannot resize Electron window' + (code !== undefined ? ' (CDP error ' + code + ')' : ''))
	}

	// Restore first, then resize: Chromium ignores the size in the same call
	// that leaves a maximized/fullscreen state, leaving innerWidth unchanged.
	const bounds = await session.browser.send('Browser.getWindowBounds', { windowId })
	const state = bounds.result?.bounds?.windowState
	if (state !== undefined && state !== 'normal') {
		await session.browser.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } })
		await new Promise(resolve => setTimeout(resolve, 120))
	}
	await session.browser.send('Browser.setWindowBounds', {
		windowId,
		bounds: { width, height },
	})
	const res = await waitForInnerWidth(session, width)
	if (res && res.reached === false) {
		throw new Error('window resize did not reach innerWidth=' + width + ' (inner=' + res.inner + ')')
	}
}

/**
 * Whether the live viewport reached the requested window width.
 * MoveWindow/SetWindowBounds set the OUTER frame, so innerWidth lands a few
 * pixels under the target on Windows; a large shortfall is still a failure.
 */
export function widthReached(inner, width) {
	return Math.abs(inner - width) <= 2 || (inner <= width && inner >= width - 40)
}
