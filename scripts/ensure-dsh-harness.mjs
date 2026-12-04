/**
 * Ensure dsh/harness is a sparse checkout of deepseek-harness at the pinned
 * commit (same as dsh/client/SOURCE.md), with the full packages/vendor graph
 * needed for real `tsc` + `tsdown --env.DSH_BUILD_FACE=client`.
 *
 * Usage: node scripts/ensure-dsh-harness.mjs [--force]
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const harnessDir = join(repoRoot, 'dsh', 'harness');
const force = process.argv.includes('--force');

const PINNED = (() => {
	const source = join(repoRoot, 'dsh', 'client', 'SOURCE.md');
	if (!existsSync(source)) {
		return '841f76d3c51966375ebed9b25512ebce4ac02079';
	}
	const m = /Commit:\s*([0-9a-f]{7,40})/i.exec(readFileSync(source, 'utf8'));
	return m?.[1] ?? '841f76d3c51966375ebed9b25512ebce4ac02079';
})();

const SPARSE_PATHS = [
	'packages',
	'vendor',
	'scripts',
	'patches',
	'apps',
	'benchmarks',
	'native/system',
];

function run(cmd, args, opts = {}) {
	const r = spawnSync(cmd, args, {
		cwd: opts.cwd ?? repoRoot,
		stdio: 'inherit',
		shell: false,
		env: process.env,
	});
	if (r.status !== 0) {
		throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`);
	}
}

function runCapture(cmd, args, cwd) {
	const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: false });
	if (r.status !== 0) {
		throw new Error(`${cmd} ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
	}
	return (r.stdout || '').trim();
}

if (force && existsSync(harnessDir)) {
	console.log('removing existing harness (--force)');
	rmSync(harnessDir, { recursive: true, force: true });
}

const stampPath = join(harnessDir, '.dsh-harness-stamp.json');
if (existsSync(join(harnessDir, '.git')) && existsSync(stampPath)) {
	const stamp = JSON.parse(readFileSync(stampPath, 'utf8'));
	const head = runCapture('git', ['rev-parse', 'HEAD'], harnessDir);
	if (stamp.commit === PINNED && head.startsWith(PINNED.slice(0, 7))) {
		console.log(`harness ok at ${head.slice(0, 12)} (${harnessDir})`);
		process.exit(0);
	}
}

mkdirSync(dirname(harnessDir), { recursive: true });
if (!existsSync(join(harnessDir, '.git'))) {
	console.log(`cloning sparse harness → ${harnessDir}`);
	mkdirSync(harnessDir, { recursive: true });
	run('git', ['clone', '--filter=blob:none', '--sparse', '--no-checkout',
		'https://github.com/deepseek-ai/deepseek-harness.git', harnessDir]);
}

console.log(`checking out ${PINNED}`);
run('git', ['-C', harnessDir, 'fetch', '--depth', '1', 'origin', PINNED]);
run('git', ['-C', harnessDir, 'sparse-checkout', 'init', '--cone']);
run('git', ['-C', harnessDir, 'sparse-checkout', 'set', ...SPARSE_PATHS]);
run('git', ['-C', harnessDir, 'checkout', '--force', PINNED]);

// Root config files are not always included by cone sparse dirs; materialize explicitly.
const rootFiles = [
	'package.json',
	'pnpm-workspace.yaml',
	'pnpm-lock.yaml',
	'tsconfig.json',
	'tsconfig.base.json',
	'tsconfig.base.client.json',
	'tsconfig.client.json',
	'tsconfig.host.json',
	'tsdown.config.ts',
	'.npmrc',
];
for (const file of rootFiles) {
	const r = spawnSync('git', ['-C', harnessDir, 'checkout', PINNED, '--', file], {
		cwd: repoRoot,
		stdio: 'inherit',
		shell: false,
	});
	if (r.status !== 0) {
		console.warn(`skip missing root file: ${file}`);
	}
}

const head = runCapture('git', ['rev-parse', 'HEAD'], harnessDir);
writeFileSync(stampPath, `${JSON.stringify({
	commit: PINNED,
	head,
	sparse: SPARSE_PATHS,
	updatedAt: new Date().toISOString(),
}, null, '\t')}\n`);
console.log(`harness ready ${head.slice(0, 12)}`);
