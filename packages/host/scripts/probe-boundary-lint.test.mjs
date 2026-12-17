/**
 * R-29 counterexample: one line of cross-module import on either side must
 * make the native lint (eslint.config.js no-restricted-imports, run through
 * build/oxlint.ts) report an error.
 *
 * The fixture files are created only for the duration of this probe and are
 * removed in `finally`, so the tree never carries a boundary violation.
 * (A static fixture under src/ also turns the T1 static probe red; the point
 * of the counterexample is that the native lint must catch what T1 catches.)
 *
 * Cases (both directions, relative and bare):
 *   1. src -> packages/host, relative path
 *   2. packages/host -> src, relative path
 *   3. src -> packages/host, bare package name dsh-ide
 *   4. packages/host -> packages/workbench, bare package name dsh-ide-workbench
 *
 * Usage: node packages/host/scripts/probe-boundary-lint.test.mjs
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..', '..')

const CASES = [
	{
		name: 'src -> packages/host relative',
		file: join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', '__boundaryLintCounterexample.ts'),
		text: "import { thing } from '../../../../../../packages/host/src/adapters/runtime/borrow/paths.ts'\nexport const x = thing\n",
	},
	{
		name: 'packages/host -> src relative',
		file: join(repoRoot, 'packages', 'host', 'scripts', '__boundaryLintCounterexample.mjs'),
		text: "import { SESSION_ROOT } from '../../workbench/src/vs/platform/dsh/common/dshProtocol.ts'\nexport const x = SESSION_ROOT\n",
	},
	{
		name: 'src -> packages/host bare name',
		file: join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', '__boundaryLintCounterexampleBare.ts'),
		text: "import 'dsh-ide'\n",
	},
	{
		name: 'packages/host -> packages/workbench bare name',
		file: join(repoRoot, 'packages', 'host', 'scripts', '__boundaryLintCounterexampleBare.mjs'),
		text: "import 'dsh-ide-workbench'\n",
	},
]

for (const c of CASES) {
	assert.equal(existsSync(c.file), false, `fixture must not pre-exist: ${c.file}`)
}

let result
try {
	for (const c of CASES) { mkdirSync(dirname(c.file), { recursive: true }); writeFileSync(c.file, c.text, 'utf8') }
	const relFiles = CASES.map(c => c.file.slice(repoRoot.length + 1).replaceAll('\\', '/'))
	result = spawnSync(process.execPath, ['packages/workbench/build/oxlint.ts', ...relFiles], {
		cwd: repoRoot,
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024,
	})
	const out = (result.stdout || '') + (result.stderr || '')
	for (const c of CASES) {
		const line = out.split(/\r?\n/).find(l => l.includes(c.file) && l.includes('(no-restricted-imports)') && l.includes('Error'))
		assert.ok(line, `${c.name}: expected a no-restricted-imports ERROR, output:\n${out.slice(0, 2000)}`)
	}
	assert.notEqual(result.status, 0, 'counterexample must make lint exit non-zero')
	console.log(`OK boundary-lint counterexample: ${CASES.length}/${CASES.length} cross-module imports are lint errors`)
} finally {
	for (const c of CASES) {
		if (existsSync(c.file)) unlinkSync(c.file)
		// mkdirSync({recursive:true}) above may have created directories that did
		// not exist before; prune them so the probe leaves no empty scaffolding
		// behind (R-30 P2-d: the first run created packages/workbench/packages/workbench/...).
		let dir = dirname(c.file)
		while (dir.length > repoRoot.length && existsSync(dir) && readdirSync(dir).length === 0) {
			rmdirSync(dir)
			dir = dirname(dir)
		}
	}
}
