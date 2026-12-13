/**
 * R5 offline readiness: quality gate + CDP audit/perf scripts present and
 * self-describing when no live IDE is attached.
 *
 * Usage: node scripts/dsh-r5-check.mjs
 *        pnpm run dsh:r5-check
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const scripts = [
	'dsh-quality.mjs',
	'dsh-adaptive-audit.mjs',
	'dsh-settings-audit.mjs',
	'dsh-rightbar-audit.mjs',
	'dsh-perf-resize.mjs',
	'apply-ide-client-overlays.mjs',
]

let failed = 0
for (const name of scripts) {
	const path = join(repoRoot, 'scripts', name)
	if (!existsSync(path)) {
		console.error(`missing ${path}`)
		failed += 1
	} else {
		console.log(`ok ${name}`)
	}
}

console.log('\n══ apply-ide-client-overlays ══')
{
	const result = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'apply-ide-client-overlays.mjs')], {
		cwd: repoRoot,
		stdio: 'inherit',
	})
	if ((result.status ?? 1) !== 0) failed += 1
}

console.log('\n══ dsh:quality ══')
{
	const result = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'dsh-quality.mjs')], {
		cwd: repoRoot,
		stdio: 'inherit',
	})
	if ((result.status ?? 1) !== 0) failed += 1
}

console.log('\n══ CDP probes (optional; skip when no IDE) ══')
const port = process.env.DSH_CDP_PORT || '9229'
let cdpUp = false
try {
	const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(800) })
	cdpUp = res.ok
} catch {
	cdpUp = false
}
if (!cdpUp) {
	console.log(`SKIP no CDP on 127.0.0.1:${port} — run with IDE --remote-debugging-port=${port} for:`)
	console.log('  pnpm run dsh:audit-adaptive -- --port', port)
	console.log('  pnpm run dsh:audit-settings -- --port', port)
	console.log('  pnpm run dsh:perf-resize -- --port', port)
} else {
	for (const [label, file] of [
		['audit-adaptive', 'dsh-adaptive-audit.mjs'],
		['audit-settings', 'dsh-settings-audit.mjs'],
		['audit-rightbar', 'dsh-rightbar-audit.mjs'],
		['perf-resize', 'dsh-perf-resize.mjs'],
	]) {
		console.log(`\n── ${label} ──`)
		// G14: exercise the height axis on every surface audit when attached.
		const extra = label === 'perf-resize' ? [] : ['--heights', '480,400,340']
		const result = spawnSync(process.execPath, [join(repoRoot, 'scripts', file), '--port', port, ...extra], {
			cwd: repoRoot,
			stdio: 'inherit',
		})
		if ((result.status ?? 1) !== 0) failed += 1
	}
}

if (failed > 0) {
	console.error(`\n${failed} R5 check step(s) failed`)
	process.exit(1)
}
console.log('\nR5 check passed (offline gate green; CDP ran only if attached)')
