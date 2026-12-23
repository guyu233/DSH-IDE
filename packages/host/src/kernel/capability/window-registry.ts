/**
 * AO-17 P0 — per-window registry + routing priority (pure kernel, no I/O).
 *
 * IDE main reports every BrowserWindow over C1 (`POST /dsh-ide/ide/window`):
 * opened / ready / focus / blur / workspace-changed / closing / closed.
 * The Host keeps one authoritative table and resolves a capability target by
 * the priority fixed in plan 33 §5.2:
 *   explicit target -> window of the same workspace (ready) -> focused window
 *   -> any ready window (read-only safe only) -> none (typed error upstream).
 * Nothing here performs effects; callers own presence + dispatch.
 */

/** Window lifecycle state as reported by IDE main. */
export type WindowState = 'opened' | 'ready' | 'closing' | 'closed'

export interface WindowInfo {
	/** Stable id minted by IDE main for this BrowserWindow (survives reload). */
	windowId: string
	/** Normalised workspace root path, or null when the window has no folder. */
	workspace: string | null
	focused: boolean
	state: WindowState
	/** renderer process id reported by IDE main, when known. */
	rendererPid: number | null
	/** Monotonic sequence of the last accepted update (deterministic ordering). */
	seq: number
}

export interface WindowEvent {
	type: 'opened' | 'ready' | 'focus' | 'blur' | 'workspace-changed' | 'closing' | 'closed'
	windowId?: unknown
	workspace?: unknown
	focused?: unknown
	rendererPid?: unknown
}

export interface WindowUpdateResult {
	ok: boolean
	error?: string
	window?: WindowInfo
}

/**
 * Normalise a workspace path for comparison: Windows case, separators, trailing
 * slash and short-name/symlink differences make raw strings unreliable.
 * Pure string normalisation here (slash form + lowercase drive letter + drive
 * lowercased); callers may pass an already-realpath-resolved value.
 */
export function normaliseWorkspacePath(value: unknown): string | null {
	if (typeof value !== 'string') return null
	let p = value.trim()
	if (!p) return null
	p = p.replace(/\\/g, '/')
	while (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1)
	// Drive-letter form: C:/… (keep the colon, lowercase the letter, drop repeats)
	p = p.replace(/^([A-Za-z]):\/{1,}/, (_m, d: string) => `${d.toLowerCase()}:/`)
	return p.toLowerCase()
}

function str(value: unknown): string | null {
	return typeof value === 'string' && value.trim() ? value.trim() : null
}

/**
 * Create the Host-side window registry. Every accepted event bumps `seq` and
 * returns the stored record; unknown/closed ids are rejected without throwing.
 */
export function createWindowRegistry() {
	const windows = new Map<string, WindowInfo>()
	let seq = 0

	function snapshot(windowId: string): WindowInfo | undefined {
		const w = windows.get(windowId)
		return w ? { ...w } : undefined
	}

	function list(): WindowInfo[] {
		return [...windows.values()].map((w) => ({ ...w }))
	}

	function apply(event: WindowEvent): WindowUpdateResult {
		if (!event || typeof event !== 'object') return { ok: false, error: 'window event must be an object' }
		const type = event.type
		const windowId = str(event.windowId)
		if (!windowId) return { ok: false, error: 'window event requires a string windowId' }
		const current = windows.get(windowId)

		if (type === 'opened') {
			if (current && current.state !== 'closed') return { ok: false, error: `window ${windowId} already exists` }
			const info: WindowInfo = {
				windowId,
				workspace: normaliseWorkspacePath(event.workspace),
				focused: event.focused === true,
				state: 'opened',
				rendererPid: Number.isInteger(event.rendererPid) ? event.rendererPid as number : null,
				seq: ++seq,
			}
			windows.set(windowId, info)
			return { ok: true, window: snapshot(windowId) }
		}
		if (!current) return { ok: false, error: `unknown window ${windowId}` }
		if (current.state === 'closed') return { ok: false, error: `window ${windowId} is closed` }

		switch (type) {
			case 'ready':
				current.state = 'ready'
				if (event.workspace !== undefined) current.workspace = normaliseWorkspacePath(event.workspace)
				if (Number.isInteger(event.rendererPid)) current.rendererPid = event.rendererPid as number
				if (event.focused === true) focusOnly(windowId)
				break
			case 'focus':
				if (event.focused === false) { current.focused = false } else { focusOnly(windowId) }
				break
			case 'blur':
				current.focused = false
				break
			case 'workspace-changed':
				current.workspace = normaliseWorkspacePath(event.workspace)
				break
			case 'closing':
				current.state = 'closing'
				current.focused = false
				break
			case 'closed':
				current.state = 'closed'
				current.focused = false
				break
			default:
				return { ok: false, error: `unknown window event type: ${String(type)}` }
		}
		current.seq = ++seq
		return { ok: true, window: snapshot(windowId) }
	}

	function focusOnly(windowId: string) {
		for (const [id, w] of windows) if (id !== windowId && w.focused) w.focused = false
		const w = windows.get(windowId)
		if (w) w.focused = true
	}

	function live(): WindowInfo[] {
		return [...windows.values()].filter((w) => w.state !== 'closed')
	}

	/**
	 * Plan 33 §5.2 route priority. Returns the chosen window or null when no
	 * window can serve the call (caller maps null to the no-window core / typed error).
	 * `target.windowId` is explicit; `target.workspace` is a path preference;
	 * `readOnlySafe` allows falling back to any ready window, else only same-workspace/focused.
	 */
	function route(target: { windowId?: unknown, workspace?: unknown } = {}, options: { readOnlySafe?: boolean } = {}): WindowInfo | null {
		const wantedId = str(target.windowId)
		if (wantedId) {
			const w = windows.get(wantedId)
			return w && w.state === 'ready' ? { ...w } : null
		}
		const ready = live().filter((w) => w.state === 'ready')
		const wantedWs = normaliseWorkspacePath(target.workspace)
		if (wantedWs) {
			const same = ready.filter((w) => w.workspace === wantedWs)
			if (same.length > 0) {
				const focused = same.find((w) => w.focused)
				return { ...(focused ?? same[0]) }
			}
			// Workspace given but no ready window matches: only read-only-safe calls
			// may fall through to the focused window (never silently cross-window)
			if (!options.readOnlySafe) return null
		}
		const focusedReady = ready.find((w) => w.focused)
		if (focusedReady) return { ...focusedReady }
		if (options.readOnlySafe && ready.length > 0) {
			return { ...[...ready].sort((a, b) => a.seq - b.seq)[0] }
		}
		return null
	}

	return {
		apply,
		get: snapshot,
		list,
		live,
		route,
		size: () => windows.size,
	}
}

export type WindowRegistry = ReturnType<typeof createWindowRegistry>
