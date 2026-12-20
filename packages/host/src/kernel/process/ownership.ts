/**
 * W4.1 M2 — 进程归属登记内核（纯化形态 of packages/host/src/kernel/lifecycle 的 createLifecycle()）.
 *
 * Pure: all OS process calls go through ProcessControlPort (adapters/runtime/process-control.ts).
 * Keeps the single registry per instance, reverse-registration dispose, Q21 ladder wiring.
 */
import { createProcessRegistry } from './registry.ts'
import type { ProcessControlPort, ProcessRegistry, ProcessRegistryRecord, TraceSink } from '../ports.ts'

export interface ProcessOwnershipPort {
	getIdePid(): number | null
	trackIde(pid: number | null): void
	killIdeTree(pid?: number | null, reason?: string): boolean
	installHostExitHooks(onExit: (signal?: string) => void): () => void
	registerProcess(input: any): ProcessRegistryRecord
	noteProcessExit(pid: number): boolean
	disposeProcesses(deadlineAt: number): Promise<number>
	killRemaining(reason?: string): number
	registry: ProcessRegistry
	snapshotProcesses(): { total: number; live: number; entries: ProcessRegistryRecord[] }
}

export function createProcessOwnership(deps: { control: ProcessControlPort; trace?: TraceSink }): ProcessOwnershipPort {
	const control = deps.control
	const trace: TraceSink = deps.trace ?? (() => {})
	let idePid: number | null = null

	/** W2 D1: the host-fiber process registry — this lifecycle's single table. */
	const registry = createProcessRegistry(trace)

	function getIdePid() {
		return idePid
	}

	function trackIde(pid: number | null) {
		const next = typeof pid === 'number' && pid > 0 ? pid : null
		if (next && next !== idePid) {
			registry.register({
				kind: 'ide-main',
				pid: next,
				label: 'IDE GUI main',
				parentPid: process.pid,
				source: 'launch',
				handle: control.createHandle(next),
			})
		}
		if (idePid && idePid !== next) registry.noteExit(idePid)
		idePid = next
		if (idePid) {
			trace(`lifecycle track idePid=${idePid}`)
		}
	}

	function registerProcess(input: any) {
		return registry.register({
			...input,
			handle: input?.handle ?? control.createHandle(input?.pid),
		})
	}

	function noteProcessExit(pid: number) {
		return registry.noteExit(pid)
	}

	function killIdeTree(pid: number | null = idePid, reason = 'teardown') {
		const target = typeof pid === 'number' && pid > 0 ? pid : null
		if (!target) {
			idePid = null
			return false
		}
		if (!control.isAlive(target)) {
			trace(`lifecycle kill skip (dead) idePid=${target} reason=${reason}`)
			registry.noteExit(target)
			if (idePid === target) idePid = null
			return false
		}
		const killed = control.forceKillTree(target, reason)
		registry.noteExit(target)
		if (idePid === target) idePid = null
		return killed
	}

	async function disposeProcesses(deadlineAt: number) {
		let terminated = 0
		const rows = registry.list().filter((row) => row.state === 'live' && row.pid > 0)
		for (const row of [...rows].reverse()) {
			terminated += 1
			try {
				await registry.terminateRow(row.id, deadlineAt)
			} catch (error) {
				trace(`lifecycle dispose row failed ${row.id}: ${error}`)
			}
		}
		if (idePid !== null && !registry.list().some((row) => row.kind === 'ide-main' && row.pid === idePid && row.state === 'live')) {
			idePid = null
		}
		return terminated
	}

	function killRemaining(reason = 'shutdown') {
		let killed = 0
		for (const row of registry.list()) {
			if (row.state !== 'live' || !(row.pid > 0)) continue
			if (control.forceKillTree(row.pid, reason)) killed += 1
			registry.noteExit(row.pid)
			if (row.kind === 'ide-main' && row.pid === idePid) idePid = null
		}
		return killed
	}

	const api: ProcessOwnershipPort = {
		getIdePid,
		trackIde,
		killIdeTree,
		installHostExitHooks: (onExit) => control.installHostExitHooks(onExit),
		registerProcess,
		noteProcessExit,
		disposeProcesses,
		killRemaining,
		registry,
		snapshotProcesses: () => registry.snapshot(),
	}
	return api
}
