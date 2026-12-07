/**
 * DSH product quality gate (offline).
 *
 * 1. dsh-ide-plugin offline probes (incl. launch hygiene)
 * 2. compose-shell slot contract (data-slot on portal wrappers + lib built)
 * 3. compose-shell resize Playwright test when esbuild exists (else skip)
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
failed += run('dsh:probe-plugin', process.execPath, [join(repoRoot, 'scripts', 'dsh-probe-plugin.mjs')]) === 0 ? 0 : 1
failed += run(
	'compose-shell-slot-contract',
	process.execPath,
	[join(repoRoot, 'dsh', 'client', 'compose-shell', 'tests', 'compose-shell-slot-contract.test.mjs')],
) === 0 ? 0 : 1

let hasEsbuild = false
try {
	require.resolve('esbuild')
	hasEsbuild = true
} catch {
	hasEsbuild = false
}
if (hasEsbuild) {
	const composeTest = join(repoRoot, 'dsh', 'client', 'compose-shell', 'tests', 'compose-shell-resize.test.mjs')
	failed += run('compose-shell-resize', process.execPath, ['--test', composeTest]) === 0 ? 0 : 1
} else {
	console.log('\n══ compose-shell-resize ══')
	console.log('SKIP esbuild not installed in this checkout (slot contract already checked)')
}

if (failed > 0) {
	console.error(`\n${failed} quality step(s) failed`)
	process.exit(1)
}
console.log('\nDSH quality gate passed')
