#!/usr/bin/env node
/**
 * Cold/focus launch DSH-IDE with diagnostics logging (does not wait for Host plugin reload).
 *
 * Env:
 *   DSH_IDE_LOG=trace|debug|info   (default: trace)
 *   DSH_IDE_CDP=1|9229             (default: 9229)
 *   DSH_IDE_FOLDER=<abs path>      (default: repo root)
 *
 * Logs:
 *   ~/.dsh/dsh-ide-trace.log       Door/plugin + this launcher traces
 *   ~/.dsh/dsh-ide-stdout.log      Electron/IDE stdout when DSH_IDE_LOG set
 *   %LOCALAPPDATA%/dsh-ide/vscode-data/logs/   workbench window logs
 *
 * Usage:
 *   node scripts/dsh-launch-debug.mjs
 *   node scripts/dsh-launch-debug.mjs D:\some\folder
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { discoverDsh } from '../dsh-ide-plugin/launch/borrow/index.mjs'
import { resolveAppDir } from '../dsh-ide-plugin/launch/app-dir.mjs'
import { launch } from '../dsh-ide-plugin/launch/launch.mjs'
import { ENDPOINT_FILE, readEndpoint } from '../dsh-ide-plugin/peer/endpoint.mjs'
import { stateRoot } from '../dsh-ide-plugin/launch/borrow/index.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
process.env.DSH_IDE_LOG ||= 'trace'
process.env.DSH_IDE_CDP ||= '9229'

const folderArg = process.argv[2] && !process.argv[2].startsWith('-')
	? resolve(process.argv[2])
	: (process.env.DSH_IDE_FOLDER ? resolve(process.env.DSH_IDE_FOLDER) : repoRoot)

const dshDir = join(homedir(), '.dsh')
mkdirSync(dshDir, { recursive: true })
const launcherLog = join(dshDir, 'dsh-ide-trace.log')
appendFileSync(launcherLog, `${new Date().toISOString()} dsh-launch-debug start folder=${folderArg} log=${process.env.DSH_IDE_LOG} cdp=${process.env.DSH_IDE_CDP}\n`)

const endpoint = readEndpoint()
const parentPid = endpoint?.pid && Number.isInteger(endpoint.pid) ? endpoint.pid : process.pid

const found = discoverDsh()
if (!found) {
	console.error('FAIL: DSH Desktop install not found (borrow discover)')
	process.exit(1)
}

const pluginRoot = join(repoRoot, 'dsh-ide-plugin')
const appDir = resolveAppDir({
	pluginRoot,
	configured: undefined,
})
if (!appDir || !existsSync(join(appDir, 'out', 'main.js'))) {
	console.error(`FAIL: IDE appDir missing out/main.js (compile first). tried=${appDir}`)
	console.error('  Run: pnpm run compile   or ensure out/ exists')
	process.exit(1)
}

console.log(`Desktop=${found.root}`)
console.log(`Electron=${found.version}`)
console.log(`appDir=${appDir}`)
console.log(`parentPid=${parentPid}`)
console.log(`folder=${folderArg}`)
console.log(`DSH_IDE_LOG=${process.env.DSH_IDE_LOG}`)
console.log(`DSH_IDE_CDP=${process.env.DSH_IDE_CDP}`)
console.log(`trace â†?${launcherLog}`)
console.log(`stdout â†?${join(dshDir, 'dsh-ide-stdout.log')}`)
console.log(`workbench logs â†?${join(stateRoot(), 'vscode-data', 'logs')}`)

const result = await launch({
	root: found.root,
	version: found.version,
	appDir,
	extraArgs: existsSync(folderArg) ? [folderArg] : [],
	parentPid,
	existingIdePid: endpoint?.idePid ?? null,
	watchMs: 15_000,
})

console.log(JSON.stringify({
	ok: true,
	kind: result.kind,
	pid: result.pid,
	reused: result.reused,
	userDataDir: result.userDataDir,
}, null, '\t'))

appendFileSync(launcherLog, `${new Date().toISOString()} dsh-launch-debug done kind=${result.kind} pid=${result.pid} reused=${!!result.reused}\n`)

// Refresh endpoint idePid if Door file exists (best-effort; Host owns the file).
if (endpoint && result.pid) {
	try {
		const next = { ...endpoint, idePid: result.pid, updatedAt: new Date().toISOString() }
		writeFileSync(ENDPOINT_FILE, `${JSON.stringify(next, null, '\t')}\n`)
	} catch {
		// Host may rewrite; ignore.
	}
}
