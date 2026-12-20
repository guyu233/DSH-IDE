/**
 * W2 process ownership registry — one table per host plugin fiber (D1, Q19–Q22).
 *
 * The plugin fiber owns ONE table for every process the IDE tree contains:
 *   - root GUI main (ide-main)
 *   - UtilityProcess children (extensionHost / ptyHost / sharedProcess / utilityWorker)
 *   - business subprocesses (dap / terminal-shell / extension-subprocess / lsp)
 *
 * Every row carries a handle with `terminate()` and `waitForExit()`; the Q21
 * five-step ladder walks the table in reverse registration order during the
 * dispose step and only falls back to force-kill in the kill step.
 *
 * Ownership is the plugin fiber's: `adapters/dsh-channel/attach.ts` registers one
 * outer-scope `ctx.effect` disposer that runs the shutdown sequence (teardown →
 * drain → flush → dispose → kill). The DSH subprocess service dispose is a
 * backstop only — it waits for the whole composition to unload and does not
 * fire on a plugin unload (W0-1).
 */


export interface ProcessHandle {
	/** Start the provider's termination procedure on this managed range. */
	terminate(): void | Promise<void>
	/** Resolve true when the managed range is empty, false when the signal aborted first. */
	waitForExit(signal?: AbortSignal): Promise<boolean>
}

export interface ProcessRegistryInput {
	kind: string
	pid: number
	label?: string
	parentPid?: number | null
	source?: string
	handle?: ProcessHandle
}

export interface ProcessRegistryRecord {
	id: string
	kind: string
	pid: number
	label: string
	parentPid: number | null
	source: string
	state: 'live' | 'exited'
	registeredAt: number
	exitedAt: number | null
}

export interface ProcessRegistrySnapshot {
	total: number
	live: number
	entries: ProcessRegistryRecord[]
}

export interface ProcessRegistry {
	register(input: ProcessRegistryInput): ProcessRegistryRecord
	noteExit(pid: number): boolean
	noteExitById(id: string): boolean
	list(): ProcessRegistryRecord[]
	snapshot(): ProcessRegistrySnapshot
	terminateRow(id: string, deadlineAt: number): Promise<boolean>
}

interface InternalRecord extends ProcessRegistryRecord {
	handle: ProcessHandle | null
}




/** H20=A P1: exited rows are kept bounded to the most recent 256 (FIFO prune). */
export const MAX_EXITED_ROWS = 256


function view(record: InternalRecord): ProcessRegistryRecord {
	const { handle: _handle, ...rest } = record
	return { ...rest }
}

/**
 * Create the host-fiber process registry.
 *
 * Ordering: registration order is spawn order; the dispose step iterates it
 * in reverse (effect 逆序) so dependants go before their parents.
 */
export function createProcessRegistry(onTrace?: (line: string) => void): ProcessRegistry {
	let nextId = 0
	const rows: InternalRecord[] = []
	const trace = onTrace ?? (() => {})

	function pruneExited(): void {
		let exited = 0
		for (const row of rows) if (row.state === 'exited') exited += 1
		while (exited > MAX_EXITED_ROWS) {
			const index = rows.findIndex((row) => row.state === 'exited')
			if (index < 0) break
			rows.splice(index, 1)
			exited -= 1
		}
	}

	function register(input: ProcessRegistryInput): ProcessRegistryRecord {
		const live = rows.find((row) => row.state === 'live' && row.pid === input.pid && row.kind === input.kind)
		if (live) return view(live)
		const row: InternalRecord = {
			id: `proc-${++nextId}`,
			kind: String(input.kind ?? 'unknown'),
			pid: Number(input.pid ?? 0),
			label: typeof input.label === 'string' ? input.label : '',
			parentPid: typeof input.parentPid === 'number' ? input.parentPid : null,
			source: typeof input.source === 'string' ? input.source : 'host',
			state: 'live',
			registeredAt: Date.now(),
			exitedAt: null,
			handle: input.handle ?? null,
		}
		rows.push(row)
		pruneExited()
		trace(`process register id=${row.id} kind=${row.kind} pid=${row.pid} parentPid=${row.parentPid ?? '-'} source=${row.source}`)
		return view(row)
	}

	function noteExit(pid: number): boolean {
		let marked = false
		for (const row of rows) {
			if (row.state === 'live' && row.pid === pid) {
				row.state = 'exited'
				row.exitedAt = Date.now()
				marked = true
			}
		}
		if (marked) {
			pruneExited()
			const kinds = rows.filter((row) => row.pid === pid && row.state === 'exited').map((row) => row.kind).join(',')
			trace(`process exit pid=${pid} kinds=${kinds}`)
		}
		return marked
	}

	function noteExitById(id: string): boolean {
		const row = rows.find((item) => item.id === id && item.state === 'live')
		if (!row) return false
		row.state = 'exited'
		row.exitedAt = Date.now()
		pruneExited()
		trace(`process exit id=${row.id} kind=${row.kind} pid=${row.pid}`)
		return true
	}

	function list(): ProcessRegistryRecord[] {
		return rows.map(view)
	}

	function snapshot() {
		return {
			total: rows.length,
			live: rows.filter((row) => row.state === 'live').length,
			entries: list(),
		}
	}

	/**
	 * Dispose step for one row: terminate() → waitForExit() against the
	 * ladder's deadline. Returns true when the row is known exited.
	 */
	async function terminateRow(id: string, deadlineAt: number): Promise<boolean> {
		const row = rows.find((item) => item.id === id)
		if (!row || row.state !== 'live') return true
		try {
			await row.handle?.terminate?.()
		} catch { /* provider may be gone already */ }
		try {
			const remaining = Math.max(1, deadlineAt - Date.now())
			const signal = AbortSignal.timeout(remaining)
			const gone = row.handle ? await row.handle.waitForExit(signal) : true
			if (gone) {
				row.state = 'exited'
				row.exitedAt = Date.now()
				trace(`process exit id=${row.id} kind=${row.kind} pid=${row.pid} via=terminate-row`)
			}
			return gone
		} catch {
			return false
		}
	}

	return { register, noteExit, noteExitById, list, snapshot, terminateRow }
}
