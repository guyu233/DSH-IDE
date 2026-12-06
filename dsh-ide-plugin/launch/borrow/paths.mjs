/**
 * Shared filesystem roots for the DSH Desktop borrow layer.
 * All borrowed / materialised paths hang off these constants.
 */
import { join } from 'node:path'
import { homedir } from 'node:os'

export const EXE_NAME = 'DeepSeek Harness.exe'
export const BORROW_MANIFEST_VERSION = 1

/** Chromium/Electron files to hardlink from the Desktop install. `resources/` is excluded. */
export const ELECTRON_RUNTIME_FILES = [
	EXE_NAME,
	'version',
	'ffmpeg.dll',
	'd3dcompiler_47.dll',
	'dxcompiler.dll',
	'dxil.dll',
	'vk_swiftshader.dll',
	'vulkan-1.dll',
	'icudtl.dat',
	'resources.pak',
	'chrome_100_percent.pak',
	'chrome_200_percent.pak',
	'snapshot_blob.bin',
	'v8_context_snapshot.bin',
	'vk_swiftshader_icd.json',
	/** Open-source license texts next to the borrowed exe (About / compliance). */
	'LICENSE.electron.txt',
	'LICENSES.chromium.html',
]

/** Branding files hardlinked into `<runtime>/resources/` (beside the app junction). */
export const ELECTRON_RESOURCE_FILES = [
	'icon.png',
	'tray.ico',
]

/** Writable state owned by this plugin (runtime copies, vscode-data, borrow manifest). */
export function stateRoot(env = process.env) {
	return join(env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'dsh-ide')
}

export function runtimeDir(version, env = process.env) {
	return join(stateRoot(env), 'runtime', version)
}

export function borrowManifestPath(env = process.env) {
	return join(stateRoot(env), 'borrow-manifest.json')
}

/** γ install-time ready stamp — hot path start refuses without a valid stamp. */
export function readyStampPath(env = process.env) {
	return join(stateRoot(env), 'ready-stamp.json')
}

/** Writable shim dir: node.cmd / pnpm.cmd / python.cmd for terminals & PATH. */
export function shimBinDir(env = process.env) {
	return join(stateRoot(env), 'bin')
}

/** IDE `--user-data-dir` under the plugin state root. */
export function userDataDir(env = process.env) {
	return join(stateRoot(env), 'vscode-data')
}

/** IDE `--extensions-dir` under the plugin state root. */
export function extensionsDir(env = process.env) {
	return join(stateRoot(env), 'vscode-extensions')
}

/** Relative roots under a Desktop install that Host/IDE may resolve by absolute path. */
export const INSTALL_REL = {
	asar: ['resources', 'app.asar'],
	unpacked: ['resources', 'app.asar.unpacked'],
	primaryRuntime: ['resources', 'runtime', 'primary-runtime'],
	node: ['resources', 'runtime', 'primary-runtime', 'dependencies', 'node', 'bin', 'node.exe'],
	pnpmEntry: ['resources', 'runtime', 'primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpm.cjs'],
	pnpxEntry: ['resources', 'runtime', 'primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpx.cjs'],
	python: ['resources', 'runtime', 'primary-runtime', 'dependencies', 'python', 'python.exe'],
	/** Official `dsh.cmd` directory — leave in install; prepend to PATH. */
	dshCliBin: ['resources', 'runtime', 'cli', 'bin'],
	deepseekModules: ['resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai'],
	unpackedModules: ['resources', 'app.asar.unpacked', 'dsh', 'node_modules'],
	/** Whole unpacked tree — hook for future sharp / speech / office natives. */
	unpackedRoot: ['resources', 'app.asar.unpacked'],
	versionsJson: ['resources', 'runtime', 'versions.json'],
	runtimeJson: ['resources', 'runtime', 'primary-runtime', 'runtime.json'],
}
