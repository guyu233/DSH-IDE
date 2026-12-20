/**
 * adapters/native/control — R3 native control plane (Job Object + WM_CLOSE +
 * waitForExit) and C observation surface (windows-process-tree 0.8.0).
 *
 * H22=A+C: both participate in every start/stop flow; there is no JS fallback
 * lane for the native gate (H15=B fail closed).
 */
import { loadNative, loadWindowsProcessTree, nativePluginRoot, type NativeControlBinding, type WptBinding } from './index.ts'

export interface ProcessTreeRow {
	pid: number
	ppid: number
	name: string
	memory?: number
	commandLine?: string
}

let controlBinding: NativeControlBinding | null | undefined
let wptBinding: WptBinding | null | undefined

function control(): NativeControlBinding | null {
	if (controlBinding !== undefined) return controlBinding
	try {
		controlBinding = loadNative(nativePluginRoot())
	} catch {
		controlBinding = null
	}
	return controlBinding
}

function wpt(): WptBinding | null {
	if (wptBinding !== undefined) return wptBinding
	try {
		wptBinding = loadWindowsProcessTree(nativePluginRoot())
	} catch {
		wptBinding = null
	}
	return wptBinding
}

/** Test seam: reset cached bindings (probes only). */
export function resetNativeControlCache(): void {
	controlBinding = undefined
	wptBinding = undefined
}

export function attachJob(pid: number): boolean {
	if (process.platform !== 'win32') return false
	const binding = control()
	if (!binding || typeof binding.attachJob !== 'function') return false
	try {
		return binding.attachJob(pid) === true
	} catch {
		return false
	}
}

export function terminateJob(pid: number): boolean {
	if (process.platform !== 'win32') return false
	const binding = control()
	if (!binding || typeof binding.terminateJob !== 'function') return false
	try {
		return binding.terminateJob(pid) === true
	} catch {
		return false
	}
}

export function isProcessInJob(pid: number): boolean | null {
	if (process.platform !== 'win32') return null
	const binding = control()
	if (!binding || typeof binding.isProcessInJob !== 'function') return null
	try {
		return binding.isProcessInJob(pid)
	} catch {
		return null
	}
}

export function closeWindowsForPid(pid: number): number {
	if (process.platform !== 'win32') return 0
	const binding = control()
	if (!binding || typeof binding.closeWindowsForPid !== 'function') return 0
	try {
		return binding.closeWindowsForPid(pid) | 0
	} catch {
		return 0
	}
}

export function killPids(pids: number[]): number {
	const clean = pids.filter((pid) => Number.isInteger(pid) && pid > 0)
	if (clean.length === 0) return 0
	if (process.platform === 'win32') {
		const binding = control()
		if (binding && typeof binding.killPids === 'function') {
			try {
				return binding.killPids(clean) | 0
			} catch {
				return 0
			}
		}
	}
	let killed = 0
	for (const pid of clean) {
		try {
			process.kill(pid, 'SIGKILL')
			killed += 1
		} catch {
			/* already gone */
		}
	}
	return killed
}

/** H23=A: AsyncTask + AbortSignal; resolves true on exit, false when aborted first. */
export async function waitForExitNative(pid: number, signal?: AbortSignal): Promise<boolean | null> {
	if (process.platform !== 'win32') return null
	const binding = control()
	if (!binding || typeof binding.waitForExit !== 'function') return null
	try {
		const outcome = await binding.waitForExit(pid, signal ?? null)
		return outcome === true
	} catch {
		return null
	}
}

/** C observation: the process tree rooted at pid (Memory|CommandLine). */
export function snapshotProcessTree(pid: number): Promise<ProcessTreeRow[]> {
	if (process.platform !== 'win32') return Promise.resolve([])
	const binding = wpt()
	if (!binding) return Promise.resolve([])
	return new Promise((resolvePromise) => {
		try {
			binding.getProcessList(
				pid,
				(list) => resolvePromise(Array.isArray(list) ? list.map((row) => ({ pid: row.pid, ppid: row.ppid, name: row.name, memory: row.memory, commandLine: row.commandLine })) : []),
				binding.ProcessDataFlag.Memory | binding.ProcessDataFlag.CommandLine,
			)
		} catch {
			resolvePromise([])
		}
	})
}

/** C observation: every live process on the machine (for manifest-external checks). */
export function snapshotAllProcesses(): Promise<ProcessTreeRow[]> {
	if (process.platform !== 'win32') return Promise.resolve([])
	const binding = wpt()
	if (!binding) return Promise.resolve([])
	return new Promise((resolvePromise) => {
		try {
			binding.getAllProcesses(
				(list) => resolvePromise(Array.isArray(list) ? list.map((row) => ({ pid: row.pid, ppid: row.ppid, name: row.name, memory: row.memory, commandLine: row.commandLine })) : []),
				binding.ProcessDataFlag.Memory | binding.ProcessDataFlag.CommandLine,
			)
		} catch {
			resolvePromise([])
		}
	})
}

/** True when the tree rooted at pid still has any live row. */
export async function treeHasResidual(pid: number): Promise<boolean> {
	const rows = await snapshotProcessTree(pid)
	return rows.some((row) => row.pid === pid)
}
