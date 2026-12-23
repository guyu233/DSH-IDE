/**
 * AO-17 P0 — centralized capability dispatcher (plan 33 §5.3), pure kernel core.
 *
 * The IDE main process is the single inbox consumer; this module only decides
 * WHERE a job goes. No I/O, no timers: callers own the IPC / timeout / settlement.
 *
 * Decision order (§5.2):
 *   1. explicit `target.windowId`  → that window (missing / not ready → typed 'target-unavailable')
 *   2. `target.workspace`          → same-workspace ready window; otherwise, for
 *                                    `required:'any'` only, the focused ready window;
 *                                    for ui/headless jobs → typed 'target-unavailable'
 *   3. no target                   → focused ready window → any ready window for
 *                                    readOnlySafe jobs; for `required:'ui'` without
 *                                    windows → typed 'no-window'
 *   4. `required:'headless'` / a job whose capability is classified headless →
 *      `headless:<kind>` executor (model B P1 hook)
 *
 * A job never silently crosses windows: the caller gets either one explicit
 * workerId or a typed error code from the frozen error map.
 */
import type { CapabilityRequired, CapabilityTarget, IdeCapabilityJob } from './inbox.ts'

/** Window view consumed by the dispatcher (mirrors kernel/capability/window-registry.ts WindowInfo). */
export interface DispatchWindow {
	windowId: string
	workspace: string | null
	focused: boolean
	state: string
	seq: number
}

export type DispatchDecision =
	| { kind: 'window', workerId: string, window: DispatchWindow, reason: string }
	| { kind: 'headless', workerId: string, reason: string }
	| { kind: 'error', code: 'target-unavailable' | 'no-window' | 'no-window-for-capability', error: string }

/** Capabilities that are read-only safe (may fall back to any ready window). */
export const READ_ONLY_SAFE_CAPABILITIES: ReadonlySet<string> = new Set([
	'ide.diagnostics', 'ide.buffers', 'ide.context', 'ide.testFailures', 'ide.searchView',
	'ide.scmStatus', 'ide.terminalTail', 'ide.statPath',
])

/** Capabilities that need a renderer (UI) worker. Others may run headless when required allows. */
export const UI_CAPABILITIES: ReadonlySet<string> = new Set([
	'ide.showDiff', 'ide.bus', 'ide.format', 'ide.openFile',
])

/** AO-17 P1 (model B): capabilities the headless executor implements; with no ready window, `required:'any'` jobs fall back to `headless:host`. */
export const HEADLESS_CAPABILITIES: ReadonlySet<string> = new Set(['ide.scmStatus', 'ide.buffers', 'ide.searchView', 'ide.diagnostics', 'ide.format', 'ide.statPath'])

/** AO-17 P2: windowless diagnostics/format are served by the language-service host (LSH). */
export const LSH_CAPABILITIES: ReadonlySet<string> = new Set(['ide.diagnostics', 'ide.format'])

export function isReadOnlySafe(capability: string): boolean {
	return READ_ONLY_SAFE_CAPABILITIES.has(capability)
}

export function workerIdForWindow(windowId: string): string {
	return `win:${windowId}`
}

export function headlessWorkerId(kind = 'host'): string {
	return `headless:${kind}`
}

function readyWindows(windows: DispatchWindow[]): DispatchWindow[] {
	return windows.filter((w) => w.state === 'ready')
}

function sameWorkspace(a: string | null, b: string | undefined): boolean {
	if (a === null || b === undefined) return false
	return a.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() === b.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

/**
 * Decide where one inbox job runs. `windows` is the current registry snapshot
 * (kernel window-registry `list()` shape works as-is).
 */
export function decideDispatch(job: Pick<IdeCapabilityJob, 'capability' | 'target' | 'required'>, windows: DispatchWindow[]): DispatchDecision {
	const target: CapabilityTarget = job.target ?? {}
	const required: CapabilityRequired = job.required === 'ui' || job.required === 'headless' || job.required === 'any' ? job.required : 'any'
	const ready = readyWindows(windows)

	// 0. required:'headless' is a hard requirement (plan 33 §5.3): never sent to a window.
	//    UI-only capabilities cannot run headless → typed error.
	if (required === 'headless') {
		if (HEADLESS_CAPABILITIES.has(job.capability)) {
			return { kind: 'headless', workerId: headlessWorkerId(), reason: 'headless-required' }
		}
		if (UI_CAPABILITIES.has(job.capability)) {
			return { kind: 'error', code: 'target-unavailable', error: `${job.capability} needs a UI window but the job requires headless` }
		}
		return { kind: 'headless', workerId: headlessWorkerId(), reason: 'headless-required' }
	}

	// 1. explicit windowId: never falls back to another window.
	if (target.windowId !== undefined) {
		const hit = ready.find((w) => w.windowId === target.windowId)
		if (hit) return { kind: 'window', workerId: workerIdForWindow(hit.windowId), window: hit, reason: 'explicit-window' }
		return { kind: 'error', code: 'target-unavailable', error: `window ${target.windowId} is not ready` }
	}

	// 2. workspace preference.
	if (target.workspace !== undefined) {
		const same = ready.filter((w) => sameWorkspace(w.workspace, target.workspace))
		if (same.length > 0) {
			const pick = same.find((w) => w.focused) ?? [...same].sort((a, b) => a.seq - b.seq)[0]
			return { kind: 'window', workerId: workerIdForWindow(pick.windowId), window: pick, reason: 'same-workspace' }
		}
		// AO-17 P2: windowless — diagnostics/format are served by LSH for the requested workspace.
		if (ready.length === 0 && HEADLESS_CAPABILITIES.has(job.capability)) {
			return { kind: 'headless', workerId: headlessWorkerId(), reason: LSH_CAPABILITIES.has(job.capability) ? 'lsh-fallback' : 'headless-fallback' }
		}
		// No ready window with that workspace: never cross silently (headless jobs were
		// already routed before this point).
		return { kind: 'error', code: 'target-unavailable', error: `no ready window for workspace ${target.workspace}` }
	}

	// 3. no target: focused ready window first.
	const focused = ready.find((w) => w.focused)
	if (focused) return { kind: 'window', workerId: workerIdForWindow(focused.windowId), window: focused, reason: 'focused-window' }

	// 5. read-only safe falls back to any ready window.
	if (isReadOnlySafe(job.capability) && ready.length > 0) {
		const pick = [...ready].sort((a, b) => a.seq - b.seq)[0]
		return { kind: 'window', workerId: workerIdForWindow(pick.windowId), window: pick, reason: 'read-only-fallback' }
	}

	// 5b. AO-17 P1: no ready window but the headless executor implements this capability.
	if (ready.length === 0 && HEADLESS_CAPABILITIES.has(job.capability)) {
		return { kind: 'headless', workerId: headlessWorkerId(), reason: LSH_CAPABILITIES.has(job.capability) ? 'lsh-fallback' : 'headless-fallback' }
	}

	// 6. nothing can serve it: typed error (no-window / no-window-for-capability).
	if (ready.length === 0 && UI_CAPABILITIES.has(job.capability)) {
		return { kind: 'error', code: 'no-window', error: `${job.capability} requires a ready window; none is open` }
	}
	return { kind: 'error', code: 'no-window-for-capability', error: `no ready window can serve ${job.capability} (required=${required})` }
}
