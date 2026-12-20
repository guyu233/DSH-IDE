/**
 * Offline quality gate for packages/host.
 *
 * Runs probe-*.test.mjs scripts that do not require a live Host or IDE window.
 * Bridge / launch-focus probes stay opt-in (need Host / cold start).
 * Workbench/IDE-facing probes live in packages/workbench/test/dsh-probes and
 * run through scripts/dsh-workbench-probes.mjs (H18=C).
 *
 * Usage: node scripts/dsh-probe-plugin.mjs
 * Exit 0 only if every offline probe exits 0.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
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

let failed = 0
/**
 * Every probe runs against its own throwaway $DSH_HOME. Probes that import
 * runtime modules resolve state-file paths at import time; without this, a
 * probe that forgets its own fixture writes trace lines into the live Host log
 * and may attempt to clear the live discovery file (guard-only protection).
 */
const realDshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const isolatedRoot = mkdtempSync(join(tmpdir(), 'dsh-ide-probe-home-'))
for (const name of probes) {
	const path = join(scriptsDir, name)
	const probeHome = join(isolatedRoot, name.replace(/[^\w.-]+/g, '_'))
	mkdirSync(probeHome, { recursive: true })
	console.log(`\n── ${name} ──`)
	const result = spawnSync(process.execPath, [path], {
		cwd: pluginRoot,
		stdio: 'inherit',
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
	if (result.status !== 0) {
		failed += 1
		console.error(`${name} failed with exit ${result.status ?? 'null'}`)
	}
}

rmSync(isolatedRoot, { recursive: true, force: true })

if (failed > 0) {
	console.error(`\n${failed}/${probes.length} offline probes failed`)
	process.exit(1)
}

console.log(`\n${probes.length} offline probes passed`)
