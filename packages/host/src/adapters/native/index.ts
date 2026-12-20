/**
 * adapters/native — TS loader for the Rust napi-rs addon + the vendored
 * windows-process-tree observation surface (H15/H22-C).
 */
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { nativeGate } from './native-gate.ts'

export { nativeGate }

export interface NativeSample { pid: number; rssBytes?: number; handles?: number }
export interface NativeSampleBatch { at: number; samples: NativeSample[] }
export interface NativeDiscovery { appPaths?: string; uninstall?: string }
export interface WptProcessInfo { pid: number; ppid: number; name: string; memory?: number; commandLine?: string }
export interface WptProcessTreeNode { pid: number; name: string; memory?: number; commandLine?: string; children: WptProcessTreeNode[] }

export interface NativeControlBinding {
	sampleProcesses(pids: number[]): NativeSampleBatch
	discoverRegistry(): NativeDiscovery
	attachJob?(pid: number): boolean
	terminateJob?(pid: number): boolean
	isProcessInJob?(pid: number): boolean | null
	closeWindowsForPid?(pid: number): number
	killPids?(pids: number[]): number
	waitForExit?(pid: number, signal?: AbortSignal | null): Promise<boolean>
}
export type RustBinding = NativeControlBinding
export type WptBinding = {
	ProcessDataFlag: { Memory: number; CommandLine: number; None: number }
	getProcessTree(rootPid: number, callback: (tree: WptProcessTreeNode | undefined) => void, flags?: number): void
	getProcessList(rootPid: number, callback: (list: WptProcessInfo[] | undefined) => void, flags?: number): void
	getAllProcesses(callback: (list: WptProcessInfo[]) => void, flags?: number): void
}

let rust: RustBinding | null = null
let wpt: WptBinding | null = null

export function loadNative(pluginRoot: string): RustBinding {
	if (rust === null) rust = createRequire(join(pluginRoot, 'package.json'))(join(pluginRoot, 'native', 'index.js')) as RustBinding
	return rust
}

export function loadWindowsProcessTree(pluginRoot: string): WptBinding {
	if (wpt === null) wpt = createRequire(join(pluginRoot, 'package.json'))(join(pluginRoot, 'native', 'vendor', 'windows-process-tree', 'lib', 'index.js')) as WptBinding
	return wpt
}

import { fileURLToPath } from 'node:url'
/** Default root derived from this file's location (works in src and dist layouts). */
export function nativePluginRoot(): string {
	return fileURLToPath(new URL('../../../', import.meta.url))
}
