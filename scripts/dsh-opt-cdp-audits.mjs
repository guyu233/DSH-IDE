#!/usr/bin/env node
/**
 * Overall-optimization CDP audit runner (stage 1; stages 3/4 re-run it).
 * Rebuilds an isolated Host+IDE environment and runs the four CDP audits
 * (adaptive / rightbar / settings / perf-resize) against the real staged app.
 * Promoted from .build/wave5/run-cdp-audits.mjs with repo-relative paths and
 * shared helpers; outputs under .build/opt/cdp/.
 *
 * Run under Electron-as-Node (same as dsh-opt-connected.mjs):
 *   $env:ELECTRON_RUN_AS_NODE='1'
 *   & "<Desktop>\DeepSeek Harness.exe" scripts/dsh-opt-cdp-audits.mjs
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, copyFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import {
	repoRoot, appDir, pluginRoot, sleep, freePort, cdpEval, waitFor, killTree, pidAlive,
	prepareProfile, setRunEnv, startHostPeer, waitForHostEndpoint, USABLE_EXPR, parseUsable, machineFingerprint,
} from './dsh-opt-env.mjs'

const outDir = join(repoRoot, '.build', 'opt', 'cdp')
const invocationStamp = new Date().toISOString().replace(/[:.]/g, '-')
const runDir = join(outDir, `run-${invocationStamp}`)
const rawDir = join(runDir, 'raw')
const logPath = join(outDir, 'cdp-audits.log')
mkdirSync(runDir, { recursive: true }); mkdirSync(rawDir, { recursive: true })
const log = (line) => { const s = `${new Date().toISOString()} ${line}`; appendFileSync(logPath, s + '\n'); console.log(s) }

/** AUDIT_ONLY="startdoors,rightbar" narrows one debugging round; unset runs every audit. */
const only = (process.env.AUDIT_ONLY || '').split(',').map((name) => name.trim()).filter((name) => name.length > 0)
const keep = (name) => only.length === 0 || only.includes(name)

function runAudit(name, script, args, extraEnv = {}) {
	if (!keep(name)) {
		console.log(`── ${name} skipped (AUDIT_ONLY) ──`)
		return { name, exit: 0, skipped: true }
	}
	const outFile = join(rawDir, `${name}.log`)
	const jsonOut = join(rawDir, `${name}.json`)
	const r = spawnSync(process.execPath, [script, ...args], { cwd: repoRoot, encoding: 'utf8', windowsHide: true, timeout: 900000, env: { ...process.env, ...extraEnv, AUDIT_JSON_OUT: jsonOut } })
	writeFileSync(outFile, `$ node ${script} ${args.join(' ')}\nexit=${r.status}\n${r.stdout || ''}${r.stderr ? '\n[stderr]\n' + r.stderr : ''}\n`)
	console.log(`── ${name} exit=${r.status} ──`)
	console.log((r.stdout || '').trim().split('\n').slice(-6).join('\n'))
	if (r.stderr) console.log('[stderr]', (r.stderr || '').trim().slice(-500))
	return { name, exit: r.status, outFile, jsonOut: existsSync(jsonOut) ? jsonOut : null }
}

async function main() {
	const report = { at: new Date().toISOString(), ok: false, audits: [], steps: [], errors: [], machine: machineFingerprint(), cdpPort: null }
	let hostChild = null, idePid = null, hostPid = null
	try {
		const profileDir = prepareProfile(runDir)
		setRunEnv(runDir)
		const { installPrepare } = await import('file:///' + join(pluginRoot, 'src', 'adapters', 'runtime', 'install-prepare.ts').replaceAll('\\', '/'))
		const installed = await installPrepare({ pluginRoot, appDir })
		if (!installed.ok) throw new Error(`installPrepare failed: ${installed.error}`)
		log(`installPrepare ok runtime=${installed.stamp.runtimeDir}`)
		report.steps.push({ installPrepare: true, runtime: installed.stamp.runtimeDir })
		hostChild = startHostPeer(runDir, profileDir)
		report.hostPid = hostChild.pid
		const endpoint = await waitForHostEndpoint(runDir)
		hostPid = endpoint.pid ?? hostChild.pid
		report.hostEndpoint = { port: endpoint.port, pid: hostPid }
		log(`host peer pid=${hostPid} port=${endpoint.port}`)
		const cdpPort = await freePort(9320)
		process.env.DSH_IDE_CDP = String(cdpPort)
		report.cdpPort = cdpPort
		const { launch } = await import('file:///' + join(pluginRoot, 'src', 'adapters', 'runtime', 'launch.ts').replaceAll('\\', '/'))
		const t0 = Date.now()
		const started = await launch({ stamp: installed.stamp, extraArgs: [repoRoot], existingIdePid: null, kind: 'cold', trackIde: () => {} })
		idePid = started.pid
		report.idePid = idePid
		log(`launched IDE pid=${idePid} cdp=${cdpPort}`)
		const ready = await waitFor(async () => (await cdpEval(cdpPort, 'document.readyState')) === 'complete', 90000, 250)
		if (!ready.value) throw new Error('workbench not ready within 90s')
		log(`window ready after ${Date.now() - t0}ms`)
		const usable = await waitFor(async () => parseUsable(await cdpEval(cdpPort, USABLE_EXPR)), 120000, 500)
		if (!usable.value) throw new Error('DSH surface not usable within 120s')
		report.windowReadyMs = ready.ms; report.dshUsableMs = Date.now() - t0
		report.usable = usable.value
		log(`DSH usable after ${report.dshUsableMs}ms slots=${usable.value.slots}`)
		const notice = await cdpEval(cdpPort, `JSON.stringify((() => {
			const text = document.body ? document.body.innerText : '';
			const dialogText = [...document.querySelectorAll('[role="dialog"]')].map(el => el.textContent || '').join(' ');
			return { hasPreviewNotice: /Preview Notice|预览版说明|still in preview|仍处于预览阶段/.test(text), hasDialogCopy: /Preview Notice|预览版说明|still in preview|仍处于预览阶段/.test(dialogText), dialogs: document.querySelectorAll('[role="dialog"]').length, bodyLength: text.length };
		})())`)
		log(`preview notice check: ${notice}`)
		report.previewNotice = notice
		const shown = spawnSync('pwsh', ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', join(repoRoot, 'scripts', 'dsh-opt-show-window.ps1'), '-TargetPid', String(idePid)], { encoding: 'utf8', windowsHide: true, timeout: 30000 })
		log(`show window: exit=${shown.status} ${(shown.stdout || '').trim()} ${(shown.stderr || '').trim().slice(0, 200)}`)
		await sleep(1000)
		report.audits.push(runAudit('adaptive', join(repoRoot, 'scripts', 'dsh-adaptive-audit.mjs'), ['--port', String(cdpPort), '--heights', '860,600']))
		report.audits.push(runAudit('rightbar', join(repoRoot, 'scripts', 'dsh-rightbar-audit.mjs'), ['--port', String(cdpPort), '--window-pid', String(idePid), '--heights', '860,600']))
	report.audits.push(runAudit('startdoors', join(repoRoot, 'scripts', 'dsh-startdoors-audit.mjs'), ['--port', String(cdpPort)], {}, ))
		const openedSettings = keep('settings') ? await cdpEval(cdpPort, `(async () => {
			const r = await window.__DSH_IDE__.runCommand('dsh.openSettings');
			for (let i = 0; i < 60; i++) { await new Promise(res => setTimeout(res, 250)); const root = document.querySelector('.dsh-settings-editor'); if (root && root.querySelector('.dsh-settings-editor-host')) return JSON.stringify({ ok: true, result: r }); }
			return JSON.stringify({ ok: false, result: r });
		})()`, 30000) : '"skipped"'
		log(`open settings: ${openedSettings}`)
		report.openSettings = openedSettings
		if (String(openedSettings).includes('"ok":true')) report.audits.push(runAudit('settings', join(repoRoot, 'scripts', 'dsh-settings-audit.mjs'), ['--port', String(cdpPort), '--window-pid', String(idePid), '--heights', '860,600']))
		else report.errors.push('settings editor did not open')
		report.audits.push(runAudit('browser', join(repoRoot, 'scripts', 'dsh-browser-audit.mjs'), ['--port', String(cdpPort)]))
		report.audits.push(runAudit('docpreview', join(repoRoot, 'scripts', 'dsh-docpreview-audit.mjs'), ['--port', String(cdpPort)]))
		const perf = runAudit('perf-resize', join(repoRoot, 'scripts', 'dsh-perf-resize.mjs'), ['--port', String(cdpPort)])
		if (existsSync(join(repoRoot, '.build', 'dsh-perf-resize.cpuprofile'))) copyFileSync(join(repoRoot, '.build', 'dsh-perf-resize.cpuprofile'), join(rawDir, 'perf-resize.cpuprofile'))
		report.audits.push(perf)
		// TF-29: the seven audits (startdoors added for the IDE start-page doors). A narrowed
		// AUDIT_ONLY run cannot reach ok=true; diagnostics outside the seven never count.
		const expected = ['adaptive', 'rightbar', 'startdoors', 'settings', 'browser', 'docpreview', 'perf-resize']
		const counted = report.audits.filter((a) => expected.includes(a.name))
		report.ok = report.errors.length === 0 && only.length === 0 && expected.every((name) => counted.some((a) => a.name === name)) && counted.every((a) => a.exit === 0)
	} catch (error) {
		report.errors.push(error instanceof Error ? error.stack ?? error.message : String(error))
		log(`ERROR ${report.errors[report.errors.length - 1]}`)
	} finally {
		if (idePid) { killTree(idePid); const gone = await waitFor(() => !pidAlive(idePid), 15000, 500); report.ideClosed = !!gone.value; log(`IDE closed=${report.ideClosed}`) }
		if (hostChild) {
			try { hostChild.send({ type: 'shutdown' }) } catch { /* ignore */ }
			const gone = await waitFor(() => !pidAlive(hostPid ?? hostChild.pid), 15000, 500)
			if (!gone.value) { killTree(hostPid ?? hostChild.pid); await waitFor(() => !pidAlive(hostPid ?? hostChild.pid), 10000, 500) }
			report.hostClosed = !pidAlive(hostPid ?? hostChild.pid)
			log(`host closed=${report.hostClosed}`)
		}
		writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n')
		writeFileSync(join(rawDir, 'summary.json'), JSON.stringify(report, null, 2) + '\n')
		log(`DONE ok=${report.ok} errors=${JSON.stringify(report.errors.map((e) => String(e).split('\n')[0]))}`)
		process.exit(report.ok ? 0 : 1)
	}
}
main().catch((error) => { log(`FATAL ${error?.stack ?? error}`); process.exit(1) })
