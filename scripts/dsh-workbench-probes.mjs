/**
 * Offline quality gate for the workbench/IDE-facing probes (H18=C).
 *
 * H18=C physically moved the probes that measure the workbench/IDE surface out
 * of packages/host/scripts to packages/workbench/test/dsh-probes. They keep
 * their own isolated DSH_HOME, exactly like the host offline runner.
 *
 * Usage: node scripts/dsh-workbench-probes.mjs
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const probesDir = join(repoRoot, 'packages', 'workbench', 'test', 'dsh-probes')

const probes = readdirSync(probesDir)
	.filter((name) => name.startsWith('probe-') && name.endsWith('.test.mjs'))
	.sort()

if (probes.length === 0) {
	console.error('no workbench probes found under packages/workbench/test/dsh-probes')
	process.exit(2)
}

let failed = 0
const realDshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const isolatedRoot = mkdtempSync(join(tmpdir(), 'dsh-ide-workbench-probe-home-'))
for (const name of probes) {
	const path = join(probesDir, name)
	const probeHome = join(isolatedRoot, name.replace(/[^\w.-]+/g, '_'))
	mkdirSync(probeHome, { recursive: true })
	console.log(`\n── ${name} ──`)
	const result = spawnSync(process.execPath, [path], {
		cwd: repoRoot,
		stdio: 'inherit',
		env: {
			...process.env,
			DSH_HOME: probeHome,
			DSH_PROBE_REAL_HOME: realDshHome,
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
	console.error(`\n${failed}/${probes.length} workbench probes failed`)
	process.exit(1)
}

console.log(`\n${probes.length} workbench probes passed`)
