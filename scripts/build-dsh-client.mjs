/**
 * Build dsh/client ModuleLoader libs via the upstream graph only:
 *   ensure harness → overlay dsh/client → pnpm install
 *   → Typert → host tsc → host tsdown → desktop bundle
 *   → client tsc → client tsdown → copy lib/ → compose-shell
 *
 * Usage:
 *   node scripts/build-dsh-client.mjs
 *   node scripts/build-dsh-client.mjs --skip-install
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const harnessDir = join(repoRoot, 'dsh', 'harness');
const clientDest = join(repoRoot, 'dsh', 'client');
const skipInstall = process.argv.includes('--skip-install');

function run(cmd, args, cwd, env = {}) {
	console.log(`\n== $ ${cmd} ${args.join(' ')}`);
	const r = spawnSync(cmd, args, {
		cwd,
		stdio: 'inherit',
		shell: process.platform === 'win32' && /\.cmd$/i.test(cmd),
		env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=8192', ...env },
	});
	if (r.status !== 0) {
		process.exit(r.status ?? 1);
	}
}

function runNode(script, args = []) {
	run(process.execPath, [join(__dirname, script), ...args], repoRoot);
}

function pnpm(args) {
	const cmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
	run(cmd, args, harnessDir);
}

runNode('ensure-dsh-harness.mjs');
runNode('overlay-dsh-client-into-harness.mjs');

for (const file of ['client-build-environment.ts', 'experimental-package-policy.ts', 'bundle-input-isolation.ts']) {
	const from = join(__dirname, file);
	const to = join(harnessDir, 'scripts', file);
	if (existsSync(from)) {
		cpSync(from, to);
	}
}

if (!skipInstall) {
	const corepack = spawnSync('corepack', ['--version'], { encoding: 'utf8' });
	if (corepack.status === 0) {
		run('corepack', ['prepare', 'pnpm@11.28.5', '--activate'], harnessDir);
	}
	pnpm(['install', '--frozen-lockfile']);
}

run(process.execPath, ['--import', 'tsx/esm', join(harnessDir, 'scripts', 'generate-typert.ts')], harnessDir);
pnpm(['exec', 'tsx', 'scripts/compile-referenced-projects.ts', 'host']);
pnpm(['exec', 'tsdown', '--config-loader', 'native', '--env.DSH_BUILD_FACE', 'host']);
pnpm(['--filter', '@deepseek-ai/dsh-desktop', 'run', 'bundle']);
pnpm(['exec', 'tsx', 'scripts/compile-referenced-projects.ts', 'client']);
pnpm(['exec', 'tsdown', '--config-loader', 'native', '--env.DSH_BUILD_FACE', 'client']);

const harnessClient = join(harnessDir, 'packages', 'client');
const copied = [];
const missing = [];

function hasClientLib(libDir) {
	return existsSync(join(libDir, 'client.js'))
		|| existsSync(join(libDir, 'client.browser.js'))
		|| existsSync(join(libDir, 'index.js'));
}

for (const ent of readdirSync(clientDest, { withFileTypes: true })) {
	if (!ent.isDirectory() || ent.name === 'compose-shell') {
		continue;
	}
	if (!existsSync(join(clientDest, ent.name, 'package.json'))) {
		continue;
	}
	const fromLib = join(harnessClient, ent.name, 'lib');
	const toLib = join(clientDest, ent.name, 'lib');
	if (!existsSync(fromLib) || !hasClientLib(fromLib)) {
		missing.push(ent.name);
		continue;
	}
	if (existsSync(toLib)) {
		rmSync(toLib, { recursive: true, force: true });
	}
	mkdirSync(dirname(toLib), { recursive: true });
	cpSync(fromLib, toLib, { recursive: true });
	copied.push(ent.name);
	const entry = ['client.js', 'client.browser.js', 'index.js']
		.map(n => join(toLib, n))
		.find(existsSync);
	const kb = entry ? (statSync(entry).size / 1024).toFixed(1) : '?';
	console.log(`copy lib ${ent.name} (${kb}KB)`);
}

run(process.execPath, [join(__dirname, 'build-compose-shell.mjs')], repoRoot);

const packages = [...copied, 'compose-shell'].sort();
const stamp = {
	generatedAt: new Date().toISOString(),
	method: 'scripts/build-dsh-client.mjs',
	pipeline: [
		'generate-typert',
		'compile-referenced-projects host',
		'tsdown DSH_BUILD_FACE=host',
		'desktop bundle',
		'compile-referenced-projects client',
		'tsdown DSH_BUILD_FACE=client',
		'compose-shell',
	],
	harness: harnessDir,
	packages,
	missing: missing.sort(),
};
writeFileSync(join(clientDest, 'lib-manifest.json'), `${JSON.stringify(stamp, null, '\t')}\n`);
writeFileSync(join(clientDest, 'LIB_SOURCE.md'), `# Built \`lib/\` provenance

- Method: \`scripts/build-dsh-client.mjs\`
- Harness: \`dsh/harness\` @ commit in \`SOURCE.md\`
- Pipeline: Typert → host \`tsc\` → host \`tsdown\` → desktop bundle → client \`tsc\` → client \`tsdown\` → copy \`lib/\` → compose-shell
- CSS modules: lightningcss via \`dsh/client/tsdown.client.ts\` (\`dsh-css-modules-inline\`)
- Generated: ${stamp.generatedAt}
- Packages: ${packages.length}
${missing.length ? `- Missing lib: ${missing.join(', ')}\n` : ''}
Editable source: \`dsh/client/*/src\`. Rebuild:

\`\`\`bash
node scripts/build-dsh-client.mjs
node scripts/build-dsh-client.mjs --skip-install
\`\`\`
`);

if (missing.length) {
	console.error(`missing lib for: ${missing.join(', ')}`);
	process.exit(1);
}
console.log(`\ndone: ${packages.length} packages`);
