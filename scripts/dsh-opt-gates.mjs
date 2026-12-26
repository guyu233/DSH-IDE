#!/usr/bin/env node
// Overall-optimization gate runner (promoted from .build/wave5/run-gates.mjs in stage 1).
// Runs each gate fresh, saves stdout+stderr per gate under .build/opt/gates/<label>/.
// Usage: node scripts/dsh-opt-gates.mjs [label]
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const label = process.argv[2] || 'run1'
const raw = join(root, '.build', 'opt', 'gates', label)
mkdirSync(raw, { recursive: true })

const gates = [
	['typecheck-client', 'node', ['node_modules/typescript/bin/tsc6', '--project', './packages/workbench/src/tsconfig.json', '--noEmit', '--skipLibCheck'], 'typecheck-client.log'],
	['dsh-quality', 'node', ['scripts/dsh-quality.mjs'], 'dsh-quality.log'],
	['boundary-scan', 'node', ['scripts/workbench-boundary-scan.mjs'], 'boundary-scan.log'],
	['client-delta', 'node', ['scripts/dsh-client-delta.mjs', '--check'], 'client-delta.log'],
	['lib-freshness', 'node', ['packages/host/scripts/probe-client-lib-freshness.test.mjs'], 'lib-freshness.log'],
	['audit-borrow', 'node', ['scripts/audit-borrow.mjs'], 'audit-borrow.log'],
	['surface-validate', 'node', ['scripts/workbench-surfaces/validate.mjs', '--catalog', 'packages/workbench/src/vs/dsh/surfaces'], 'surface-validate.log'],
	['gen-ledgers-check', 'node', ['scripts/gen-ledgers.mjs', '--check'], 'gen-ledgers-check.log'],
	['probe-groups-check', 'node', ['scripts/probe-groups.mjs', '--check'], 'probe-groups-check.log'],
	['gen-client-overlays-check', 'node', ['scripts/gen-client-overlays.mjs', '--check'], 'gen-client-overlays-check.log'],
	['sync-client-overlays-check', 'node', ['scripts/sync-client-overlays.mjs', '--check'], 'sync-client-overlays-check.log'],
	['verify-client-overlays', 'node', ['scripts/verify-client-overlays.mjs'], 'verify-client-overlays.log'],
	['overlay-tooling', 'node', ['scripts/probe-overlay-tooling.test.mjs'], 'overlay-tooling.log'],
	['upstream-sync-selfcheck', 'node', ['scripts/dsh-upstream-sync.mjs', '--to', 'current', '--dry-run'], 'upstream-sync-selfcheck.log'],
	['upstream-patch-budget', 'node', ['scripts/dsh-upstream-verify.mjs', '--budget'], 'upstream-patch-budget.log'],
	// Method spec G6 / G8: upstream API baseline and the generated upstream registry.
	['upstream-api-baseline', 'node', ['scripts/gen-upstream-api-baseline.mjs', '--check'], 'upstream-api-baseline.log'],
	['upstream-registry-check', 'node', ['scripts/gen-upstream-registry.mjs', '--check'], 'upstream-registry-check.log'],
	['materialize-check', 'node', ['scripts/materialize-dsh-client.mjs', '--check'], 'materialize-check.log'],
	['gen-sync-package-list-check', 'node', ['scripts/gen-sync-package-list.mjs', '--check'], 'gen-sync-package-list-check.log'],
	['scan-packaged-artifacts', 'node', ['scripts/dsh-scan-packaged-artifacts.mjs'], 'scan-packaged-artifacts.log'],
	['gen-peer-paths-check', 'node', ['scripts/gen-peer-paths.mjs', '--check'], 'gen-peer-paths-check.log'],
	['catalog-client-check', 'node', ['packages/host/scripts/build-catalog-client.mjs', '--check'], 'catalog-client-check.log'],
	['coexistence-probes', 'node', ['-e', "const {spawnSync}=require('child_process'); for (const p of ['probe-host-isolation.test.mjs','probe-plugin-coexistence.test.mjs','probe-desktop-ide-coexistence.test.mjs']) { const r=spawnSync(process.execPath,['packages/host/scripts/'+p],{stdio:'inherit'}); if(r.status!==0) process.exit(r.status??1); }"], 'coexistence-probes.log'],
]

const results = []
for (const [name, cmd, args, log] of gates) {
	const started = Date.now()
	const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: process.env })
	const out = (r.stdout ?? '') + (r.stderr ?? '')
	writeFileSync(join(raw, log), out, 'utf8')
	const code = r.status ?? 1
	results.push({ name, exit: code, ms: Date.now() - started, log })
	console.log(`${code === 0 ? 'OK ' : 'FAIL'} ${label} ${name} exit=${code} ${(Date.now() - started)}ms`)
	if (code !== 0) {
		const tail = out.split(/\r?\n/).filter(Boolean).slice(-12).join('\n')
		console.log('--- tail ---\n' + tail + '\n---')
	}
}
writeFileSync(join(raw, 'gates-summary.json'), JSON.stringify({ recordedAt: new Date().toISOString(), run: label, results }, null, 2) + '\n', 'utf8')
const failed = results.filter(r => r.exit !== 0)
console.log(`\n${label}: ${results.length - failed.length}/${results.length} gates green; failed: ${failed.map(f => f.name).join(', ') || 'none'}`)
process.exit(failed.length ? 1 : 0)
