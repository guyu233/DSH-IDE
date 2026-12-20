/**
 * Offline quality gate for packages/host.
 *
 * Runs probe-*.test.mjs scripts that do not require a live Host or IDE window.
 * Bridge / launch-focus probes stay opt-in (need Host / cold start).
 * Workbench/IDE-facing probes live in packages/workbench/test/dsh-probes and
 * run through scripts/dsh-workbench-probes.mjs (H18=C).
 *
 * Stage-6 (OO-16): probes run concurrently, each with its own throwaway
 * $DSH_HOME / DSH_IDE_HOST_PACKAGES_DIR. Output is buffered per probe and
 * printed in the original sorted order so the log stays deterministic.
 *
 * Usage: node scripts/dsh-probe-plugin.mjs [--concurrency N]
 * Exit 0 only if every offline probe exits 0.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { cpus, homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages/host')
const scriptsDir = join(pluginRoot, 'scripts')

/** Host / IDE live probes — not part of the offline green line. */
const skip = new Set([
	'probe-bridge.mjs',
	'probe-launch-focus.test.mjs',
	'probe-apps.test.mjs',
	'probe-ide-cdp-blank.mjs', // needs live CDP (default :9333)
	// Needs the git index and reports repository hygiene, not plugin behaviour:
	// it is a standalone gate (`node packages/host/scripts/probe-untracked-source.test.mjs`).
	// Keeping it in the runtime probe line would make the plugin's own gate fail on
	// repository state, which a shipped user install cannot have (DSH-014).
	'probe-untracked-source.test.mjs',
	// Opt-in true-device resource ledger reconciliation (H10=A): needs a live Host
	// + staged IDE window, run manually with the record path argument.
	'probe-resource-live.mjs',
])

const probes = readdirSync(scriptsDir)
	.filter(name => name.startsWith('probe-') && name.endsWith('.mjs') && !skip.has(name))
	.sort()

if (probes.length === 0) {
	console.error('no offline probes found under packages/host/scripts')
	process.exit(2)
}

const flag = process.argv.indexOf('--concurrency')
const requested = flag >= 0 ? Number(process.argv[flag + 1]) : 0
const concurrency = Math.max(1, Math.min(probes.length, Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : Math.min(8, Math.max(2, cpus().length - 1))))

/**
 * Every probe runs against its own throwaway $DSH_HOME. Probes that import
 * runtime modules resolve state-file paths at import time; without this, a
 * probe that forgets its own fixture writes trace lines into the live Host log
 * and may attempt to clear the live discovery file (guard-only protection).
 */
const realDshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const isolatedRoot = mkdtempSync(join(tmpdir(), 'dsh-ide-probe-home-'))

function runProbe(name) {
	return new Promise((resolve) => {
		const path = join(scriptsDir, name)
		const probeHome = join(isolatedRoot, name.replace(/[^\w.-]+/g, '_'))
		mkdirSync(probeHome, { recursive: true })
		const child = spawn(process.execPath, [path], {
			cwd: pluginRoot,
			stdio: ['ignore', 'pipe', 'pipe'],
			env: {
				...process.env,
				DSH_HOME: probeHome,
				// Opt-in read-only view of the real profile for freshness checks.
				DSH_PROBE_REAL_HOME: realDshHome,
				// Host peers extracted out of the Desktop `app.asar` go under
				// DSH_IDE_HOST_PACKAGES_DIR. Each probe gets its own tree so one
				// probe can never see another's extraction (DSH-013).
				DSH_IDE_HOST_PACKAGES_DIR: join(probeHome, 'host-packages'),
			},
		})
		let stdout = ''
		let stderr = ''
		child.stdout.setEncoding('utf8'); child.stdout.on('data', (chunk) => { stdout += chunk })
		child.stderr.setEncoding('utf8'); child.stderr.on('data', (chunk) => { stderr += chunk })
		child.on('error', (error) => resolve({ name, status: null, stdout, stderr: stderr + String(error?.message ?? error) + '\n' }))
		child.on('close', (status) => resolve({ name, status, stdout, stderr }))
	})
}

const results = new Array(probes.length)
let next = 0
async function worker() {
	while (next < probes.length) {
		const index = next++
		results[index] = await runProbe(probes[index])
	}
}
const started = Date.now()
await Promise.all(Array.from({ length: concurrency }, () => worker()))

let failed = 0
for (const result of results) {
	console.log(`\n── ${result.name} ──`)
	if (result.stdout) process.stdout.write(result.stdout.endsWith('\n') ? result.stdout : result.stdout + '\n')
	if (result.stderr) process.stderr.write(result.stderr.endsWith('\n') ? result.stderr : result.stderr + '\n')
	if (result.status !== 0) {
		failed += 1
		console.error(`${result.name} failed with exit ${result.status ?? 'null'}`)
	}
}

rmSync(isolatedRoot, { recursive: true, force: true })
console.log(`\n(${probes.length} offline probes, concurrency ${concurrency}, ${Date.now() - started} ms)`)

if (failed > 0) {
	console.error(`\n${failed}/${probes.length} offline probes failed`)
	process.exit(1)
}

console.log(`\n${probes.length} offline probes passed`)