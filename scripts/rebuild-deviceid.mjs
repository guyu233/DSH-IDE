/**
 * Rebuild @vscode/deviceid's Windows native for the borrowed Desktop Electron.
 *
 * The npm package ships no prebuilt `windows.node` and has no install script.
 * MSVC Spectre-mitigated libraries are also often missing, so stock node-gyp
 * fails with MSB8040. This script patches Spectre off, rebuilds against
 * package.json `nativeBuild.target`, and verifies the addon loads under the
 * borrowed Electron.
 *
 * Usage: node scripts/rebuild-deviceid.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'

const require = createRequire(import.meta.url)
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

if (process.platform !== 'win32') {
	console.log('rebuild-deviceid: skip (non-Windows)')
	process.exit(0)
}

const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
const target = pkg.nativeBuild?.target
const disturl = pkg.nativeBuild?.disturl || 'https://electronjs.org/headers'
if (!target) {
	console.error('rebuild-deviceid: package.json nativeBuild.target missing')
	process.exit(1)
}

const deviceidRoot = dirname(require.resolve('@vscode/deviceid/package.json'))
const bindingPath = join(deviceidRoot, 'binding.gyp')
const addonPath = join(deviceidRoot, 'build', 'Release', 'windows.node')

let gyp = readFileSync(bindingPath, 'utf8')
if (!/"SpectreMitigation"\s*:\s*"false"/.test(gyp)) {
	// Insert SpectreMitigation false under the win32 target block.
	if (!gyp.includes('SpectreMitigation')) {
		gyp = gyp.replace(
			/"sources"\s*:\s*\[[^\]]*\]/,
			(match) => `${match},\n          "msvs_configuration_attributes": {\n            "SpectreMitigation": "false"\n          }`,
		)
	} else {
		gyp = gyp.replace(/"SpectreMitigation"\s*:\s*"[^"]*"/, '"SpectreMitigation": "false"')
	}
	writeFileSync(bindingPath, gyp)
	console.log('rebuild-deviceid: patched SpectreMitigation=false')
}

// Repair a missing comma after /ZH:SHA_256 that breaks gyp parse if present.
gyp = readFileSync(bindingPath, 'utf8')
const fixed = gyp.replace(/"\/ZH:SHA_256"\s*\n\s*"\/Zi"/, '"/ZH:SHA_256",\n                "/Zi"')
if (fixed !== gyp) {
	writeFileSync(bindingPath, fixed)
	console.log('rebuild-deviceid: fixed binding.gyp comma after /ZH:SHA_256')
}

const electronCandidates = [
	join(process.env.LOCALAPPDATA || '', 'dsh-ide', 'runtime', String(target), 'DeepSeek Harness.exe'),
	join(homedir(), 'AppData', 'Local', 'dsh-ide', 'runtime', String(target), 'DeepSeek Harness.exe'),
]
const electron = electronCandidates.find((p) => existsSync(p))

function electronLoadsAddon() {
	if (!electron || !existsSync(addonPath)) {
		return false
	}
	const verify = spawnSync(electron, ['-e', 'require(process.argv[1]); console.log("OK")', addonPath], {
		env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
		encoding: 'utf8',
	})
	return verify.status === 0 && String(verify.stdout || '').includes('OK')
}

if (electronLoadsAddon()) {
	console.log(`rebuild-deviceid: reuse existing windows.node (loads under Electron ${target})`)
	process.exit(0)
}

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
const nodeGypCandidates = [
	join(repoRoot, 'node_modules', 'node-gyp', 'bin', 'node-gyp.js'),
	join(repoRoot, 'node_modules', 'pnpm', 'node_modules', 'node-gyp', 'bin', 'node-gyp.js'),
]
let nodeGypJs = nodeGypCandidates.find((p) => existsSync(p))
if (!nodeGypJs) {
	try {
		nodeGypJs = require.resolve('node-gyp/bin/node-gyp.js')
	} catch {
		nodeGypJs = undefined
	}
}

function run(cmd, args, cwd) {
	console.log(`== $ ${cmd} ${args.join(' ')}`)
	const r = spawnSync(cmd, args, {
		cwd,
		stdio: 'inherit',
		shell: process.platform === 'win32' && /\.cmd$/i.test(cmd),
		env: {
			...process.env,
			npm_config_runtime: 'electron',
			npm_config_target: String(target),
			npm_config_disturl: disturl,
			npm_config_build_from_source: 'true',
		},
	})
	if (r.status !== 0) {
		process.exit(r.status ?? 1)
	}
}

const rebuildArgs = ['rebuild', `--target=${target}`, `--dist-url=${disturl}`, '--runtime=electron']
if (nodeGypJs) {
	run(process.execPath, [nodeGypJs, ...rebuildArgs], deviceidRoot)
} else {
	// pnpm dlx fetches node-gyp when the workspace does not hoist it.
	run(pnpm, ['dlx', 'node-gyp@11', ...rebuildArgs], deviceidRoot)
}

if (!existsSync(addonPath)) {
	console.error(`rebuild-deviceid: missing ${addonPath}`)
	process.exit(1)
}
if (electron && !electronLoadsAddon()) {
	console.error('rebuild-deviceid: Electron load failed after rebuild')
	process.exit(1)
}
console.log(`rebuild-deviceid: ready ${addonPath}`)
