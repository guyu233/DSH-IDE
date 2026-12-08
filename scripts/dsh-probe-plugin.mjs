/**
 * Offline quality gate for dsh-ide-plugin.
 *
 * Runs probe-*.test.mjs scripts that do not require a live Host or IDE window.
 * Bridge / launch-focus probes stay opt-in (need Host / cold start).
 *
 * Usage: node scripts/dsh-probe-plugin.mjs
 * Exit 0 only if every offline probe exits 0.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'dsh-ide-plugin')
const scriptsDir = join(pluginRoot, 'scripts')

/** Host / IDE live probes — not part of the offline green line. */
const skip = new Set([
	'probe-bridge.mjs',
	'probe-launch-focus.test.mjs',
	'probe-apps.test.mjs',
	'probe-ide-cdp-blank.mjs', // needs live CDP (default :9333)
])

const probes = readdirSync(scriptsDir)
	.filter(name => name.startsWith('probe-') && name.endsWith('.mjs') && !skip.has(name))
	.sort()

if (probes.length === 0) {
	console.error('no offline probes found under dsh-ide-plugin/scripts')
	process.exit(2)
}

let failed = 0
for (const name of probes) {
	const path = join(scriptsDir, name)
	console.log(`\n── ${name} ──`)
	const result = spawnSync(process.execPath, [path], {
		cwd: pluginRoot,
		stdio: 'inherit',
		env: process.env,
	})
	if (result.status !== 0) {
		failed += 1
		console.error(`${name} failed with exit ${result.status ?? 'null'}`)
	}
}

if (failed > 0) {
	console.error(`\n${failed}/${probes.length} offline probes failed`)
	process.exit(1)
}

console.log(`\n${probes.length} offline probes passed`)
