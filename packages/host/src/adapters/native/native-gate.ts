/**
 * H15=B — startup native gate (fail closed, no JS fallback).
 *
 * Runs before any window opens: both native .node artifacts must exist and
 * load (Rust dsh-ide-native + vendored windows-process-tree 0.8.0). If not,
 * start never launches and reports native-unavailable with a repair path.
 * Only win32-x64 is supported; other platforms fail closed the same way.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

export interface NativeGateResult {
	ok: boolean
	code?: 'native-unavailable'
	error?: string
	repair?: string
}

const REPAIR = 'repair: run "node packages/host/native/scripts/build-native.mjs" (or install the shipped dsh-ide-native-win32-x64-msvc platform package) and reload the plugin'

export function nativeGate(pluginRoot: string): NativeGateResult {
	if (process.platform !== 'win32' || process.arch !== 'x64') {
		return { ok: false, code: 'native-unavailable', error: `native-unavailable: platform ${process.platform}-${process.arch} is not supported (win32-x64 only)`, repair: REPAIR }
	}
	const rustEntry = join(pluginRoot, 'native', 'index.js')
	const rustNode = join(pluginRoot, 'native', 'dsh-ide-native.win32-x64-msvc.node')
	const wptEntry = join(pluginRoot, 'native', 'vendor', 'windows-process-tree', 'lib', 'index.js')
	const wptNode = join(pluginRoot, 'native', 'vendor', 'windows-process-tree', 'build', 'Release', 'windows_process_tree.node')
	for (const [name, file] of [['rust native entry', rustEntry], ['rust native .node', rustNode], ['windows-process-tree lib', wptEntry], ['windows-process-tree .node', wptNode]]) {
		if (!existsSync(file)) {
			return { ok: false, code: 'native-unavailable', error: `native-unavailable: missing ${name} (${file})`, repair: REPAIR }
		}
	}
	try {
		const req = createRequire(join(pluginRoot, 'package.json'))
		const rust = req(rustEntry)
		if (typeof rust.sampleProcesses !== 'function' || typeof rust.discoverRegistry !== 'function') {
			return { ok: false, code: 'native-unavailable', error: 'native-unavailable: rust native exports missing (sampleProcesses/discoverRegistry)', repair: REPAIR }
		}
		const wpt = req(wptEntry)
		if (typeof wpt.getProcessTree !== 'function' || typeof wpt.getProcessList !== 'function') {
			return { ok: false, code: 'native-unavailable', error: 'native-unavailable: windows-process-tree exports missing (getProcessTree/getProcessList)', repair: REPAIR }
		}
	} catch (error) {
		return { ok: false, code: 'native-unavailable', error: `native-unavailable: native load failed: ${String((error as Error)?.message ?? error)}`, repair: REPAIR }
	}
	return { ok: true }
}
