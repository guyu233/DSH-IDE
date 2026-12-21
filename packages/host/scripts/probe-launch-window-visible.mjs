#!/usr/bin/env node
/**
 * Live probe (P0-1): drive the REAL Host `openIde` GUI spawn path and assert the
 * launched Electron window is actually visible.
 *
 * Why this probe exists: every earlier automated check called launch() directly,
 * so the Host openIde path (spawnWindowsIde -> libuv windowsHide) was never
 * exercised. A GUI child started with STARTUPINFO.wShowWindow = SW_HIDE creates
 * its Electron window hidden forever (first ShowWindow ignores nCmdShow).
 *
 * This probe starts an isolated Host peer + installPrepare, POSTs /dsh-ide/launch
 * with the endpoint credential (same route the Desktop button uses), then asks
 * Win32 (user32 IsWindowVisible on the PID's top-level window) whether a visible
 * IDE window exists. Process liveness alone is NOT enough.
 *
 * Live-only (spawns an IDE window). Opt-in: DSH_IDE_PROBE_GUI=1.
 * Usage: node packages/host/scripts/probe-launch-window-visible.mjs
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

if (process.env.DSH_IDE_PROBE_GUI !== '1') {
	console.log('SKIP launch-window-visible (live GUI probe; set DSH_IDE_PROBE_GUI=1)')
	process.exit(0)
}

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..', '..')
const env = await import(new URL('../../../scripts/dsh-opt-env.mjs', import.meta.url).href)
const { repoRoot: root, appDir, pluginRoot, sleep, waitFor, killTree, pidAlive, prepareProfile, setRunEnv, startHostPeer, waitForHostEndpoint } = env
// Never rmSync a runDir that may already contain the profile junction to
// pluginRoot: Electron's bundled Node follows junctions during recursive
// rmSync (system Node does not), which would delete the repo's packages/host.
// Use a fresh run dir per invocation and leave old ones for safe cleanup.
const runDir = join(root, '.build', 'opt', 'probes', 'launch-window-visible', `run-${Date.now()}`)
mkdirSync(runDir, { recursive: true })
let hostChild = null, idePid = null, hostPid = null
let failed = false
try {
	const profileDir = prepareProfile(runDir)
	setRunEnv(runDir)
	const { installPrepare } = await import('file:///' + join(pluginRoot, 'src', 'adapters', 'runtime', 'install-prepare.ts').replaceAll('\\', '/'))
	const installed = await installPrepare({ pluginRoot, appDir })
	if (!installed.ok) throw new Error('installPrepare failed: ' + installed.error)
	hostChild = startHostPeer(runDir, profileDir)
	hostPid = hostChild.pid
	const endpoint = await waitForHostEndpoint(runDir)
	const credFile = join(runDir, 'host-home', 'dsh-ide-editor-credential.json')
	const cred = JSON.parse(readFileSync(credFile, 'utf8'))
	const base = `http://${endpoint.host ?? '127.0.0.1'}:${endpoint.port}`
	const res = await fetch(`${base}/dsh-ide/launch`, {
		method: 'POST',
		headers: { authorization: `DshEditor ${cred.credential}`, 'content-type': 'application/json', accept: 'application/json' },
		body: JSON.stringify({ app: 'dsh-ide' }),
	})
	const body = await res.json().catch(() => ({}))
	if (!res.ok || body.ok !== true || !body.pid) throw new Error(`openIde launch failed: http=${res.status} ${JSON.stringify(body).slice(0, 300)}`)
	idePid = body.pid
	console.log(`openIde launch ok pid=${idePid} reused=${!!body.reused} phase=${body.phase ?? '?'}`)
	// Give Electron time to create its first window, then poll Win32 visibility.
	let visible = null
	const deadline = Date.now() + 60000
	while (Date.now() < deadline) {
		if (!pidAlive(idePid)) break
		const probe = spawnSync('pwsh', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
			`$w = Get-Process -Id ${idePid} -ErrorAction SilentlyContinue; if (-not $w) { 'NO_PROCESS' } else { Add-Type -Namespace Win32 -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool IsWindowVisible(IntPtr hWnd); [DllImport(\"user32.dll\")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd); [DllImport(\"user32.dll\")] public static extern bool EnumWindows(EnumProc cb, IntPtr p); public delegate bool EnumProc(IntPtr h, IntPtr p); [DllImport(\"user32.dll\")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid); [DllImport(\"user32.dll\")] public static extern bool IsWindow(IntPtr h); [DllImport(\"user32.dll\")] public static extern int GetWindowTextLength(IntPtr h); public static System.Collections.Generic.List<string> Scan(uint pid) { var r = new System.Collections.Generic.List<string>(); EnumWindows((h, p) => { uint w; GetWindowThreadProcessId(h, out w); if (w == pid) r.Add(h.ToString() + \":visible=\" + IsWindowVisible(h).ToString().ToLower() + \":titlelen=\" + GetWindowTextLength(h)); return true; }, IntPtr.Zero); return r; }'; $rows = [Win32.U]::Scan($w.Id); if ($rows.Count -eq 0) { 'NO_WINDOW' } else { $rows -join '|' } }`
		], { encoding: 'utf8', timeout: 15000 })
		const out = String(probe.stdout ?? '').trim()
		if (out.includes('visible=true')) { visible = out; break }
		await sleep(1000)
	}
	if (!visible) throw new Error('IDE process alive but no visible top-level window within 60s (openIde GUI spawn hidden?)')
	console.log(`OK launch-window-visible: openIde pid=${idePid} -> ${visible}`)
} catch (error) {
	failed = true
	console.error('FAIL launch-window-visible: ' + (error?.message ?? error))
} finally {
	if (idePid) { try { killTree(idePid) } catch {}; await waitFor(() => !pidAlive(idePid), 15000, 500) }
	if (hostChild) { try { hostChild.send({ type: 'shutdown' }) } catch {}; await waitFor(() => !pidAlive(hostPid ?? hostChild.pid), 15000, 500); if (pidAlive(hostPid ?? hostChild.pid)) { try { killTree(hostPid ?? hostChild.pid) } catch {} } }
}
if (failed) process.exit(1)