#!/usr/bin/env node
/**
 * Cold/focus launch DSH-IDE with diagnostics logging.
 *
 * Env:
 *   DSH_IDE_LOG=trace|debug|info   (default: trace)
 *   DSH_IDE_CDP=1|9229             (default: 9229)
 *   DSH_IDE_FOLDER=<abs path>      (default: repo root)
 *
 * Usage:
 *   node scripts/dsh-launch-debug.mjs
 *   node scripts/dsh-launch-debug.mjs D:\some\folder
 *
 * On Windows, run under Desktop Electron (`ELECTRON_RUN_AS_NODE=1`) so asar
 * Host peers for scrubbedParentEnv resolve. Prefer Host `/dsh-ide/launch` when
 * the EditorPeer endpoint is live.
 */
import { existsSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAppDir } from '../packages/host/src/adapters/runtime/app-dir.ts'
import { discoverDsh } from '../packages/host/src/adapters/runtime/borrow/discover.ts'
import { stateRoot, userDataDir } from '../packages/host/src/adapters/runtime/borrow/paths.ts'
import { assertReadyStamp } from '../packages/host/src/adapters/runtime/ready-stamp.ts'
import { INSTALL_INCOMPLETE } from '../packages/host/src/adapters/runtime/ready-stamp.ts'
import { decideOpenIde } from '../packages/host/src/kernel/lifecycle/open-ide.ts'
import { launch, resolveLiveIdePid } from '../packages/host/src/adapters/runtime/launch.ts'
import { createProcessControl } from '../packages/host/src/adapters/runtime/process-control.ts'
import { createProcessOwnership } from '../packages/host/src/kernel/process/ownership.ts'
const isProcessAlive = createProcessControl().isAlive
const createLifecycle = () => createProcessOwnership({ control: createProcessControl() })
import { ENDPOINT_FILE, readEndpoint } from '../packages/host/src/adapters/dsh-channel/endpoint.ts'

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

const found = discoverDsh()
if (!found) {
	console.error('FAIL: DSH Desktop install not found (borrow discover)')
	process.exit(1)
}

const pluginRoot = join(repoRoot, 'packages/host')
const appDir = resolveAppDir({ pluginRoot, configured: undefined })
if (!appDir || !existsSync(join(appDir, 'out', 'main.js'))) {
	console.error(`FAIL: IDE appDir missing out/main.js (compile first). tried=${appDir}`)
	process.exit(1)
}

const ready = assertReadyStamp()
if (!ready.ok) {
	console.error(ready.error ?? INSTALL_INCOMPLETE)
	process.exit(1)
}

const endpoint = readEndpoint()
function resolveHostParentPid() {
	if (endpoint && typeof endpoint.pid === 'number' && Number.isInteger(endpoint.pid) && isProcessAlive(endpoint.pid)) {
		return endpoint.pid
	}
	const fromEnv = Number(process.env.DSH_PARENT_PID)
	if (Number.isInteger(fromEnv) && fromEnv > 0 && isProcessAlive(fromEnv)) {
		return fromEnv
	}
	return process.pid
}

const parentPid = resolveHostParentPid()
const livePid = resolveLiveIdePid(userDataDir(), endpoint?.idePid ?? null)
const decision = decideOpenIde({
	live: !!livePid,
	path: existsSync(folderArg) ? folderArg : null,
})
const extraArgs = decision.kind === 'open-folder' || decision.kind === 'cold'
	? (decision.path ? [decision.path] : [])
	: []

console.log(`Desktop=${found.root}`)
console.log(`Electron=${found.version}`)
console.log(`appDir=${appDir}`)
console.log(`parentPid=${parentPid}`)
console.log(`livePid=${livePid ?? 'none'}`)
console.log(`kind=${decision.kind}`)
console.log(`folder=${folderArg}`)
console.log(`DSH_IDE_LOG=${process.env.DSH_IDE_LOG}`)
console.log(`DSH_IDE_CDP=${process.env.DSH_IDE_CDP}`)
console.log(`trace -> ${launcherLog}`)
console.log(`stdout -> ${join(dshDir, 'dsh-ide-stdout.log')}`)
console.log(`workbench logs -> ${join(stateRoot(), 'vscode-data', 'logs')}`)

const lifecycle = createLifecycle()
const result = await launch({
	stamp: ready.stamp,
	extraArgs,
	existingIdePid: livePid,
	parentPid,
	kind: decision.kind,
	trackIde: (pid) => lifecycle.trackIde(pid),
})

console.log(JSON.stringify({
	ok: true,
	kind: result.kind,
	pid: result.pid,
	reused: result.reused,
	userDataDir: result.userDataDir,
}, null, '\t'))

appendFileSync(launcherLog, `${new Date().toISOString()} dsh-launch-debug done kind=${result.kind} pid=${result.pid} reused=${!!result.reused}\n`)

if (endpoint && result.pid) {
	try {
		const next = { ...endpoint, idePid: result.pid, updatedAt: new Date().toISOString() }
		writeFileSync(ENDPOINT_FILE, `${JSON.stringify(next, null, '\t')}\n`)
	} catch {
		// Host may rewrite; ignore.
	}
}
