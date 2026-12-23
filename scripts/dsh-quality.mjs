/**
 * DSH product quality gate (offline).
 *
 * 0a. ten-class ledgers (R-24 + Workbench stage-0 boundary registration)
 * 0b. probe grouping (R-27): host-offline / ide-build / joint-live / boundary
 * 0c. verify-typed-errors (H21=A): no bare built-in Error in product source
 * 0d. Workbench stage-0 contract probes: boundary / surface manifest / packaging gates / host release
 * 1. packages/host offline probes (incl. launch hygiene)
 * 1b. packages/workbench/test/dsh-probes offline probes (H18=C)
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
failed += run('verify-typed-errors', process.execPath, [join(repoRoot, 'scripts', 'verify-typed-errors.mjs')]) === 0 ? 0 : 1
failed += run('probe-groups', process.execPath, [join(repoRoot, 'scripts', 'probe-groups.mjs'), '--check']) === 0 ? 0 : 1
// AO stage 4: dead-source / orphan inventory must run in the regular gate (read-only report;
// non-zero on scanner failure only). Includes the materialized packages/workbench tree.
failed += run('orphan-audit', process.execPath, [join(repoRoot, 'scripts', 'dsh-orphan-audit.mjs'), '--out', join('.build', 'orphan-audit.json')]) === 0 ? 0 : 1
for (const probe of [
	'probe-workbench-boundary.test.mjs',
	'probe-workbench-surface-manifest.test.mjs',
	'probe-workbench-surface-assembly.test.mjs',
	'probe-workbench-packaging-gates.test.mjs',
	'probe-dsh-host-release.test.mjs',
	'probe-workbench-runtime-regressions.test.mjs',
	'probe-workbench-wave3-migration.test.mjs',
	'probe-dsh-rightbar-tabs.test.mjs',
 	'probe-tool-surface-compass.test.mjs',
 	'probe-tool-surface-browser.test.mjs',
  'probe-tool-surface-docpreview.test.mjs',
]) {
	failed += run(probe.replace(/^probe-|\.test\.mjs$/g, ''), process.execPath, [join(repoRoot, 'scripts', probe)]) === 0 ? 0 : 1
}
failed += run('dsh:probe-plugin', process.execPath, [join(repoRoot, 'scripts', 'dsh-probe-plugin.mjs')]) === 0 ? 0 : 1
failed += run('dsh:workbench-probes', process.execPath, [join(repoRoot, 'scripts', 'dsh-workbench-probes.mjs')]) === 0 ? 0 : 1
failed += run(
	'workbench-authority',
	process.execPath,
	[join(repoRoot, 'packages', 'workbench', 'test', 'dsh-probes', 'probe-workbench-authority.test.mjs')],
) === 0 ? 0 : 1

failed += run(
	'shell-assets',
	process.execPath,
	[join(repoRoot, 'packages', 'workbench', 'test', 'dsh-probes', 'probe-dsh-shell-assets.test.mjs')],
) === 0 ? 0 : 1

failed += run(
	'shell-contract',
	process.execPath,
	[join(repoRoot, 'packages', 'workbench', 'test', 'dsh-probes', 'probe-dsh-shell-contract.test.mjs')],
) === 0 ? 0 : 1

failed += run(
	'shell-regression',
	process.execPath,
	[join(repoRoot, 'packages', 'workbench', 'test', 'dsh-probes', 'probe-dsh-shell-regression.test.mjs')],
) === 0 ? 0 : 1

if (failed > 0) {
	console.error(`\n${failed} quality step(s) failed`)
	process.exit(1)
}
console.log('\nDSH quality gate passed')
