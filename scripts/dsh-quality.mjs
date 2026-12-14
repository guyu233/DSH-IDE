/**
 * DSH product quality gate (offline).
 *
 * 0a. nine-class ledgers (R-24)
 * 0b. probe grouping (R-27): host-offline / ide-build / joint-live / boundary
 * 1. packages/host offline probes (incl. launch hygiene)
 * 2. shell contract (six slots + portal mount points + ctx.layout report)
 * 3. shell regression probe (R-18)
 *
 * CDP audits stay manual / nightly — they need a live EditorPeer IDE.
 *
 * Usage: node scripts/dsh-quality.mjs
 *        pnpm run dsh:quality
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(repoRoot, 'package.json'))

function run(label, command, args) {
	console.log(`\n══ ${label} ══`)
	const result = spawnSync(command, args, {
		cwd: repoRoot,
		stdio: 'inherit',
		env: process.env,
	})
	const code = result.status ?? 1
	if (code !== 0) {
		console.error(`${label} failed with exit ${code}`)
	}
	return code
}

let failed = 0
failed += run('ledgers', process.execPath, [join(repoRoot, 'scripts', 'gen-ledgers.mjs'), '--check']) === 0 ? 0 : 1
failed += run('probe-groups', process.execPath, [join(repoRoot, 'scripts', 'probe-groups.mjs'), '--check']) === 0 ? 0 : 1
failed += run('dsh:probe-plugin', process.execPath, [join(repoRoot, 'scripts', 'dsh-probe-plugin.mjs')]) === 0 ? 0 : 1
failed += run(
	'shell-contract',
	process.execPath,
	[join(repoRoot, 'packages', 'host', 'scripts', 'probe-dsh-shell-contract.test.mjs')],
) === 0 ? 0 : 1

failed += run(
	'shell-regression',
	process.execPath,
	[join(repoRoot, 'packages', 'host', 'scripts', 'probe-dsh-shell-regression.test.mjs')],
) === 0 ? 0 : 1

if (failed > 0) {
	console.error(`\n${failed} quality step(s) failed`)
	process.exit(1)
}
console.log('\nDSH quality gate passed')
