/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as fs from 'fs';
import path from 'path';
import * as os from 'os';
import * as child_process from 'child_process';
import { separateRoots, distroRoots } from './dirs.ts';
import { ensureElectronTypes } from './electronTypes.ts';
import { finishCloudSandbox } from './cloudSandbox.ts';
import { nativeBuildKeys } from './pnpm/nativeBuildEnv.ts';
import { getPnpmCommand } from '../lib/pnpm.ts';

const root = fs.realpathSync.native(path.dirname(path.dirname(path.dirname(path.dirname(import.meta.dirname)))));
const pnpm = getPnpmCommand();

function log(dir: string, message: string) {
	if (process.stdout.isTTY) {
		console.log(`\x1b[34m[${dir}]\x1b[0m`, message);
	} else {
		console.log(`[${dir}]`, message);
	}
}

function spawnAsync(command: string, args: string[], opts: child_process.SpawnOptions): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = child_process.spawn(command, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
		let output = '';
		child.stdout?.on('data', (data: Buffer) => { output += data.toString(); });
		child.stderr?.on('data', (data: Buffer) => { output += data.toString(); });
		child.on('error', reject);
		child.on('close', (code) => {
			if (code !== 0) {
				reject(new Error(`Process exited with code: ${code}\n${output}`));
			} else {
				resolve(output);
			}
		});
	});
}

/**
 * Installs a separate pnpm install root. The install is frozen when the install that runs this
 * script is: in CI (pnpm's default), `pnpm ci` (passed on by the root `.pnpmfile.mjs`), or with
 * `pnpm_config_frozen_lockfile=true` or `PNPM_CONFIG_FROZEN_LOCKFILE=true`. Otherwise it updates an
 * outdated lockfile, also when the outer install is a local `pnpm install --frozen-lockfile`: pnpm
 * doesn't pass that option on to scripts.
 */
async function pnpmInstallAsync(dir: string, env: NodeJS.ProcessEnv): Promise<void> {
	log(dir, 'Installing dependencies...');
	const output = await spawnAsync(pnpm.command, [...pnpm.args, 'install'], { env, cwd: path.join(root, dir), shell: pnpm.shell });
	if (output.trim()) {
		for (const line of output.trim().split('\n')) {
			log(dir, line);
		}
	}
}

/**
 * Removes the native build variables that the workspace's `.pnpmfile.mjs` passed to this script,
 * for roots without a pnpmfile that don't build for Electron.
 */
function clearNativeBuildEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
	for (const key of nativeBuildKeys) {
		delete env[`npm_config_${key}`];
	}
	return env;
}

function ensureAgentHarnessLink(sourceRelativePath: string, linkPath: string): 'existing' | 'junction' | 'symlink' | 'hard link' {
	if (fs.existsSync(linkPath)) {
		return 'existing';
	}

	const sourcePath = path.resolve(path.dirname(linkPath), sourceRelativePath);
	const isDirectory = fs.statSync(sourcePath).isDirectory();

	try {
		if (process.platform === 'win32' && isDirectory) {
			fs.symlinkSync(sourcePath, linkPath, 'junction');
			return 'junction';
		}

		fs.symlinkSync(sourceRelativePath, linkPath, isDirectory ? 'dir' : 'file');
		return 'symlink';
	} catch (error) {
		if (process.platform === 'win32' && !isDirectory && (error as NodeJS.ErrnoException).code === 'EPERM') {
			fs.linkSync(sourcePath, linkPath);
			return 'hard link';
		}

		throw error;
	}
}

async function runWithConcurrency(tasks: (() => Promise<void>)[], concurrency: number): Promise<void> {
	const errors: Error[] = [];
	let index = 0;

	async function worker() {
		while (index < tasks.length) {
			const i = index++;
			try {
				await tasks[i]();
			} catch (err) {
				errors.push(err as Error);
			}
		}
	}

	await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));

	if (errors.length > 0) {
		for (const err of errors) {
			console.error(err.message);
		}
		process.exit(1);
	}
}

async function main() {
	await ensureElectronTypes();

	// Older branches, such as release branches, skip their install scripts when
	// node_modules/.postinstall-state matches their inputs. Remove it on every install here, so
	// that switching back to such a branch doesn't skip an install that it needs.
	for (const file of ['.postinstall-state', '.postinstall-state-contents']) {
		fs.rmSync(path.join(root, 'node_modules', file), { force: true });
	}

	const nativeTasks: (() => Promise<void>)[] = [];
	const parallelTasks: (() => Promise<void>)[] = [];

	for (const dir of [...separateRoots, ...distroRoots]) {
		const install = (env: NodeJS.ProcessEnv) => () => pnpmInstallAsync(dir, env);

		if (dir === 'build') {
			// build/.pnpmfile.mjs sets the native module build variables: the `nativeBuild` field of
			// build/package.json, the running Node.js version and the host architecture.
			const env: NodeJS.ProcessEnv = { ...process.env };
			if (process.env['CC']) { env['CC'] = 'gcc'; }
			if (process.env['CXX']) { env['CXX'] = 'g++'; }
			if (process.env['CXXFLAGS']) { env['CXXFLAGS'] = ''; }
			if (process.env['LDFLAGS']) { env['LDFLAGS'] = ''; }
			nativeTasks.push(install(env));
		} else {
			parallelTasks.push(install(clearNativeBuildEnv({ ...process.env })));
		}
	}

	// The native roots install in parallel: each has its own node_modules, and their native modules
	// build with the headers that the preinstall installed before any of them, so their builds don't
	// download headers into node-gyp's shared cache at the same time. Set
	// VSCODE_SEQUENTIAL_NATIVE_INSTALLS to install them one at a time instead. Every install
	// finishes before a failure is reported.
	let nativeResults: PromiseSettledResult<void>[];
	if (process.env['VSCODE_SEQUENTIAL_NATIVE_INSTALLS']) {
		log('.', `Running ${nativeTasks.length} native pnpm installs one at a time (VSCODE_SEQUENTIAL_NATIVE_INSTALLS)...`);
		nativeResults = [];
		for (const task of nativeTasks) {
			nativeResults.push(...await Promise.allSettled([task()]));
		}
	} else {
		log('.', `Running ${nativeTasks.length} native pnpm installs in parallel...`);
		nativeResults = await Promise.allSettled(nativeTasks.map(task => task()));
	}
	const nativeFailures = nativeResults.filter(result => result.status === 'rejected');
	for (const failure of nativeFailures.slice(1)) {
		console.error(failure.reason);
	}
	if (nativeFailures.length > 0) {
		throw nativeFailures[0].reason;
	}

	// JS-only roots run in parallel
	const concurrency = Math.min(os.cpus().length, 8);
	log('.', `Running ${parallelTasks.length} pnpm installs with concurrency ${concurrency}...`);
	await runWithConcurrency(parallelTasks, concurrency);

	child_process.execSync('git config pull.rebase merges');
	child_process.execSync('git config blame.ignoreRevsFile .git-blame-ignore-revs');

	finishCloudSandbox();

	// Symlink .claude/ files to their canonical locations to test Claude agent harness
	const claudeDir = path.join(root, '.claude');
	fs.mkdirSync(claudeDir, { recursive: true });

	const claudeMdLink = path.join(claudeDir, 'CLAUDE.md');
	const claudeMdLinkType = ensureAgentHarnessLink(path.join('..', '.github', 'copilot-instructions.md'), claudeMdLink);
	if (claudeMdLinkType !== 'existing') {
		log('.', `Created ${claudeMdLinkType} .claude/CLAUDE.md -> .github/copilot-instructions.md`);
	}

	const claudeSkillsLink = path.join(claudeDir, 'skills');
	const claudeSkillsLinkType = ensureAgentHarnessLink(path.join('..', '.agents', 'skills'), claudeSkillsLink);
	if (claudeSkillsLinkType !== 'existing') {
		log('.', `Created ${claudeSkillsLinkType} .claude/skills -> .agents/skills`);
	}

	// DSH-IDE: @vscode/deviceid ships no windows.node; rebuild against borrowed Electron
	// when MSVC is available. getDevDeviceId also falls back to the same HKCU key.
	if (process.platform === 'win32') {
		try {
			log('.', 'Rebuilding @vscode/deviceid for Electron (best-effort)...');
			child_process.execFileSync(process.execPath, [path.join(root, 'scripts', 'rebuild-deviceid.mjs')], {
				stdio: 'inherit',
				cwd: root,
			});
		} catch (error) {
			log('.', `deviceid rebuild skipped: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
}

main().catch(err => {
	console.error(err);
	process.exit(1);
});
