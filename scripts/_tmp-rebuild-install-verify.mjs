#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import WebSocket from 'ws'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const tgz = join(repoRoot, 'dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.2.tgz')
const profile = join(homedir(), '.dsh/profiles/desktop')
const nm = join(profile, 'node_modules/dsh-ide')
const harness = join(process.env.LOCALAPPDATA, 'Programs/DeepSeek Harness/DeepSeek Harness.exe')

function run(cmd, args, opts = {}) {
	const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: 'inherit', ...opts })
	if ((r.status ?? 1) !== 0) {
		throw new Error(`${cmd} ${args.join(' ')} failed with ${r.status}`)
	}
	return r
}

function killHarness() {
	spawnSync('powershell.exe', [
		'-NoProfile', '-NonInteractive', '-Command',
		`Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Seconds 2; (Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Measure-Object).Count`,
	], { encoding: 'utf8' })
}

function sleep(ms) {
	return new Promise((r) => setTimeout(r, ms))
}

async function waitPort(port, timeoutMs = 30000) {
	const start = Date.now()
	while (Date.now() - start < timeoutMs) {
		const ok = await new Promise((resolve) => {
			const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: 800 }, (res) => {
				res.resume()
				resolve(true)
			})
			req.on('error', () => resolve(false))
			req.on('timeout', () => {
				req.destroy()
				resolve(false)
			})
		})
		if (ok) return true
		await sleep(500)
	}
	return false
}

async function probeIngest() {
	// Confirm Host still serves CDP on 9230; our IDE stub is in workbench, not Host.
	const cdp = await new Promise((resolve) => {
		http.get({ host: '127.0.0.1', port: 9230, path: '/json', timeout: 1500 }, (res) => {
			let b = ''
			res.on('data', (d) => { b += d })
			res.on('end', () => resolve({ status: res.statusCode, body: b.slice(0, 200) }))
		}).on('error', (e) => resolve({ error: e.message }))
	})
	const ingestHttp = await new Promise((resolve) => {
		http.get({ host: '127.0.0.1', port: 9230, path: '/ingest', timeout: 1500 }, (res) => {
			let b = ''
			res.on('data', (d) => { b += d })
			res.on('end', () => resolve({ status: res.statusCode, body: b.slice(0, 80) }))
		}).on('error', (e) => resolve({ error: e.message }))
	})
	const ingestWs = await new Promise((resolve) => {
		const ws = new WebSocket('ws://127.0.0.1:9230/ingest', { handshakeTimeout: 2000 })
		const t = setTimeout(() => {
			try { ws.terminate() } catch { /* ignore */ }
			resolve({ error: 'timeout' })
		}, 2500)
		ws.on('open', () => {
			clearTimeout(t)
			ws.close()
			resolve({ ok: true })
		})
		ws.on('unexpected-response', (_req, res) => {
			let b = ''
			res.on('data', (d) => { b += d })
			res.on('end', () => {
				clearTimeout(t)
				resolve({ status: res.statusCode, body: b.slice(0, 80) })
			})
		})
		ws.on('error', (e) => {
			clearTimeout(t)
			resolve({ error: e.message })
		})
	})
	return { cdp, ingestHttp, ingestWs }
}

console.log('== 1) kill Harness ==')
killHarness()

console.log('== 2) stage slim app ==')
run(process.execPath, [join(repoRoot, 'scripts/dsh-stage-slim-app.mjs'), '--from', 'dsh-ide-plugin/app'], { cwd: repoRoot })

console.log('== 3) build-plugin (probes + pack) ==')
run(process.execPath, [join(repoRoot, 'dsh-ide-plugin/scripts/build-plugin.mjs')], { cwd: repoRoot })

if (!existsSync(tgz)) throw new Error(`missing ${tgz}`)

console.log('== 4) clean install tgz ==')
killHarness()
await sleep(1500)
const tmp = join(tmpdir(), `dsh-ide-verify-${Date.now()}`)
mkdirSync(tmp, { recursive: true })
run('tar', ['-xzf', tgz, '-C', tmp])
const pkg = existsSync(join(tmp, 'package')) ? join(tmp, 'package') : tmp
if (existsSync(nm)) rmSync(nm, { recursive: true, force: true })
mkdirSync(dirname(nm), { recursive: true })
spawnSync('robocopy', [pkg, nm, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/nc', '/ns', '/np'], { encoding: 'utf8' })
rmSync(tmp, { recursive: true, force: true })

const wb = readFileSync(join(nm, 'app/out/vs/workbench/workbench.desktop.main.js'), 'utf8')
const guards = {
	dshIdeWs: wb.includes('dshIdeWs'),
	blockedMsg: wb.includes('dsh-ide blocked inspector ingest'),
	clickSpout: wb.includes('ne.CLICK,t=>{t.button===0&&(It.stop(t,!0),this.playSpout())}'),
	noInspectorInject: !/new Set\(\[\s*["']__DSH_REMOTE_ACCESS__["']\s*,\s*["']__DSH_INSPECTOR__["']/.test(
		readFileSync(join(nm, 'app/out/mainImpl.js'), 'utf8'),
	),
	media: existsSync(join(nm, 'app/out/media/letterpress-light.svg')),
}
console.log('install guards', guards)
if (!guards.dshIdeWs || !guards.blockedMsg || !guards.noInspectorInject || !guards.media) {
	throw new Error('install missing required guards')
}

console.log('== 5) restart Harness ==')
const child = spawn(harness, [], { detached: true, stdio: 'ignore' })
child.unref()
await sleep(5000)
const harnessUp = spawnSync('powershell.exe', [
	'-NoProfile', '-NonInteractive', '-Command',
	`(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Measure-Object).Count`,
], { encoding: 'utf8' })
console.log('harness processes', (harnessUp.stdout || '').trim())

// Host inspector port may take a moment after Desktop boot
await sleep(4000)
let ingest = null
for (let i = 0; i < 8; i++) {
	ingest = await probeIngest()
	if (!ingest.cdp.error) break
	await sleep(1000)
}
console.log('host 9230 probe', ingest)

console.log('== DONE ==')
console.log(JSON.stringify({
	tgz,
	installed: nm,
	guards,
	note: 'IDE shell stubs /ingest locally; Host may still 403 bare WS (expected). Open IDE Console to confirm no reconnect spam.',
}, null, 2))
