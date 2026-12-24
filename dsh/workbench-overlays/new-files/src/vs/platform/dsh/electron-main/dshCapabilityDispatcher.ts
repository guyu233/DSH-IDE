/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * AO-17 P0 — IDE-main capability dispatcher (plan 33 §5.3).
 *
 * The IDE main process is the *single* inbox consumer once a renderer announces
 * support (`DSH_CAPABILITY_WORKER_READY_CHANNEL`): it polls the Host inbox, picks
 * a target window with the kernel's routing priority (same order as
 * `packages/host/src/kernel/capability/dispatcher.ts`) and sends the job to that
 * window. The renderer executes it and answers with a result; this module
 * validates the workerId, settles the pending entry and posts the Host result.
 *
 * Pure logic with injected ports so offline probes can drive it without Electron.
 */
import type { DshIdeCapabilityName } from '../common/dshProtocol.js';

export type DshCapabilityRequired = 'ui' | 'headless' | 'any';

export interface DshDispatchWindow {
	/** Window id as reported to the Host window registry (`win:<BrowserWindow id>`). */
	windowId: string;
	workspace: string | null;
	focused: boolean;
}

export interface DshDispatchJob {
	id: string;
	capability: DshIdeCapabilityName | string;
	args: unknown;
	target?: { windowId?: string; workspace?: string };
	required?: DshCapabilityRequired;
}

export type DshDispatchDecision =
	| { kind: 'window'; windowId: string; workerId: string; reason: string }
	| { kind: 'headless'; workerId: string; reason: string }
	| { kind: 'error'; code: string; error: string };

/** Read-only safe capabilities may fall back to any ready window. */
export const DSH_READ_ONLY_SAFE_CAPABILITIES: ReadonlySet<string> = new Set([
	'ide.diagnostics', 'ide.buffers', 'ide.context', 'ide.testFailures', 'ide.searchView', 'ide.scmStatus', 'ide.terminalTail', 'ide.statPath',
]);

/** Capabilities that need a renderer (UI) worker. */
export const DSH_UI_CAPABILITIES: ReadonlySet<string> = new Set([
	'ide.showDiff', 'ide.bus', 'ide.format', 'ide.openFile',
]);

/** AO-17 P1 (model B) headless executor capabilities: when no ready window exists, `required:'any'` jobs of these kinds fall back to `headless:host` (plan 33 §6.3). */
export const DSH_HEADLESS_CAPABILITIES: ReadonlySet<string> = new Set(['ide.scmStatus', 'ide.buffers', 'ide.searchView', 'ide.diagnostics', 'ide.format', 'ide.statPath']);

/** AO-17 P2: windowless diagnostics/format are served by the language-service host (LSH). */
export const DSH_LSH_CAPABILITIES: ReadonlySet<string> = new Set(['ide.diagnostics', 'ide.format']);

function normWorkspace(value: string | null | undefined): string | null {
	if (typeof value !== 'string' || value.trim().length === 0) return null;
	let p = value.trim().replace(/\\/g, '/');
	while (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
	p = p.replace(/^([A-Za-z]):\/{1,}/, (_m, d: string) => `${d.toLowerCase()}:/`);
	return p.toLowerCase();
}

export function decideDshDispatch(job: Pick<DshDispatchJob, 'capability' | 'target' | 'required'>, windows: DshDispatchWindow[]): DshDispatchDecision {
	const target = job.target ?? {};
	const required: DshCapabilityRequired = job.required === 'ui' || job.required === 'headless' || job.required === 'any' ? job.required : 'any';
	const ready = windows;

	// required:'headless' is a hard requirement — never sent to a window.
	if (required === 'headless') {
		if (DSH_HEADLESS_CAPABILITIES.has(job.capability)) {
			return { kind: 'headless', workerId: 'headless:host', reason: 'headless-required' };
		}
		if (DSH_UI_CAPABILITIES.has(job.capability)) {
			return { kind: 'error', code: 'target-unavailable', error: `${job.capability} needs a UI window but the job requires headless` };
		}
		return { kind: 'headless', workerId: 'headless:host', reason: 'headless-required' };
	}

	// Explicit window id never falls back.
	if (target.windowId !== undefined && target.windowId.length > 0) {
		const hit = ready.find((w) => w.windowId === target.windowId);
		if (hit) return { kind: 'window', windowId: hit.windowId, workerId: hit.windowId, reason: 'explicit-window' };
		return { kind: 'error', code: 'target-unavailable', error: `window ${target.windowId} is not ready` };
	}

	// Workspace preference.
	if (target.workspace !== undefined && target.workspace.length > 0) {
		const wanted = normWorkspace(target.workspace);
		const same = ready.filter((w) => normWorkspace(w.workspace) !== null && normWorkspace(w.workspace) === wanted);
		if (same.length > 0) {
			const pick = same.find((w) => w.focused) ?? same[0];
			return { kind: 'window', windowId: pick.windowId, workerId: pick.windowId, reason: 'same-workspace' };
		}
		// AO-17 P2: windowless — diagnostics/format are served by LSH for the requested workspace.
		if (ready.length === 0 && DSH_HEADLESS_CAPABILITIES.has(job.capability)) {
			return { kind: 'headless', workerId: 'headless:host', reason: DSH_LSH_CAPABILITIES.has(job.capability) ? 'lsh-fallback' : 'headless-fallback' };
		}
		return { kind: 'error', code: 'target-unavailable', error: `no ready window for workspace ${target.workspace}` };
	}

	// No target: focused window first.
	const focused = ready.find((w) => w.focused);
	if (focused) return { kind: 'window', windowId: focused.windowId, workerId: focused.windowId, reason: 'focused-window' };

	// Read-only safe falls back to any ready window.
	if (DSH_READ_ONLY_SAFE_CAPABILITIES.has(job.capability) && ready.length > 0) {
		return { kind: 'window', windowId: ready[0].windowId, workerId: ready[0].windowId, reason: 'read-only-fallback' };
	}

	// AO-17 P1: no ready window but the capability is implemented by the headless executor → run it windowless.
	if (ready.length === 0 && DSH_HEADLESS_CAPABILITIES.has(job.capability)) {
		return { kind: 'headless', workerId: 'headless:host', reason: DSH_LSH_CAPABILITIES.has(job.capability) ? 'lsh-fallback' : 'headless-fallback' };
	}

	if (ready.length === 0 && DSH_UI_CAPABILITIES.has(job.capability)) {
		return { kind: 'error', code: 'no-window', error: `${job.capability} requires a ready window; none is open` };
	}
	return { kind: 'error', code: 'no-window-for-capability', error: `no ready window can serve ${job.capability} (required=${required})` };
}

export interface DshDispatchedJob {
	readonly id: string;
	readonly capability: string;
	readonly args: unknown;
	readonly correlationId: string;
}

/** AO-17 P2 batch 33 (plan 33 §8.4): stable error classification carried on every failed capability result. */
export interface DshDispatchFailureClass { readonly code: string; readonly retryable: boolean }

/**
 * AO-17 P2 batch 33: classify one dispatcher/headless/LSH failure message into the plan 33 §8.4 taxonomy
 * so DSH can tell 可重试 from 不可重试 without parsing prose. Unknown failures fail closed (not retryable).
 * pure; first matching rule wins.
 */
export function classifyDispatchFailure(message: unknown): DshDispatchFailureClass {
	const text = typeof message === 'string' ? message : String(message ?? '');
	if (/window-closing/.test(text)) return { code: 'window-closing', retryable: true };
	if (/background-unavailable/.test(text)) return { code: 'background-unavailable', retryable: true };
	if (/version-mismatch/.test(text)) return { code: 'version-mismatch', retryable: false };
	if (/workspace-mismatch/.test(text)) return { code: 'workspace-mismatch', retryable: false };
	if (/no-language-service/.test(text)) return { code: 'no-language-service', retryable: false };
	if (/no-window|requires a ready window|no ready window|is not ready|needs a workspace|outside the workspace/.test(text)) return { code: 'no-window', retryable: true };
	if (/initialize failed|server-start|format failed|language-server failed|language server failed|cannot write|not readable/.test(text)) return { code: 'server-start-failed', retryable: true };
	if (/is backing off|timed out|did not answer|exited|is disposed|reaped/.test(text)) return { code: 'reaped', retryable: true };
	return { code: 'capability-failed', retryable: false };
}

export interface DshCapabilityResult {
	readonly id: string;
	readonly ok: boolean;
	readonly value?: unknown;
	readonly error?: string;
	/** AO-17 P2 batch 33: plan 33 §8.4 code + retryable classification on failures (absent on success). */
	readonly code?: string;
	readonly retryable?: boolean;
}

export interface DshCapabilityDispatcherDeps {
	/** Current ready windows (most recently registered first for deterministic picks). */
	windows: () => DshDispatchWindow[];
	/** Send one dispatched job to a renderer window. */
	send: (windowId: string, job: DshDispatchedJob) => void;
	/** Post the settled result to the Host (dshLink.reportCapabilityResult). */
	report: (result: DshCapabilityResult) => Promise<void>;
	log?: (message: string) => void;
	/** Per-job guard when the renderer never answers (default 20 s; Host ask timeout is 30 s). */
	timeoutMs?: number;
	/** AO-17 P1 (model B): optional headless executor for jobs the dispatcher routes to `headless:host`. */
	headless?: (job: DshDispatchJob) => Promise<{ ok: boolean; value?: unknown; error?: string }>;
}

export interface PendingDispatch {
	readonly workerId: string;
	readonly capability: string;
}

export function createDshCapabilityDispatcher(deps: DshCapabilityDispatcherDeps) {
	const timeoutMs = typeof deps.timeoutMs === 'number' && deps.timeoutMs > 0 ? deps.timeoutMs : 20_000;
	const pending = new Map<string, PendingDispatch>();
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	let seq = 0;
	const log = (m: string) => { try { deps.log?.(m); } catch { /* logging must not break dispatch */ } };

	function clear(id: string): void {
		const t = timers.get(id);
		if (t !== undefined) clearTimeout(t);
		timers.delete(id);
		pending.delete(id);
	}

	function reportResult(result: DshCapabilityResult): void {
		const classified = result.ok === true || result.code !== undefined
			? result
			: (() => { const c = classifyDispatchFailure(result.error); return { ...result, code: c.code, retryable: c.retryable } })();
		void Promise.resolve()
			.then(() => deps.report(classified))
			.catch((error) => log(`report ${result.id} failed: ${error instanceof Error ? error.message : String(error)}`));
	}

	/** Decide and send one job. Returns the decision for callers/tests. */
	function dispatch(job: DshDispatchJob): DshDispatchDecision {
		if (pending.has(job.id)) {
			log(`job ${job.id} is already in flight; ignored`);
			return { kind: 'error', code: 'duplicate', error: `job ${job.id} is already in flight` };
		}
		const decision = decideDshDispatch(job, deps.windows());
		if (decision.kind === 'error') {
			log(`job ${job.id} (${job.capability}) not dispatchable: ${decision.code} ${decision.error}`);
			reportResult({ id: job.id, ok: false, error: decision.error });
			return decision;
		}
		if (decision.kind === 'headless') {
			const executor = deps.headless;
			if (executor === undefined) {
				const error = `headless executor is not available yet for ${job.capability}`;
				log(`job ${job.id}: ${error}`);
				reportResult({ id: job.id, ok: false, error });
				return decision;
			}
			pending.set(job.id, { workerId: decision.workerId, capability: job.capability });
			const timer = setTimeout(() => {
				if (!pending.has(job.id)) return;
				clear(job.id);
				log(`job ${job.id} headless ${job.capability} timed out after ${timeoutMs}ms`);
				reportResult({ id: job.id, ok: false, error: `headless ${job.capability} did not answer within ${timeoutMs}ms`, code: 'reaped', retryable: true });
			}, timeoutMs);
			timers.set(job.id, timer);
			void Promise.resolve().then(() => executor(job)).then((outcome) => {
				if (!pending.has(job.id)) return;
				clear(job.id);
				reportResult(outcome.ok ? { id: job.id, ok: true, value: outcome.value ?? null } : { id: job.id, ok: false, error: outcome.error ?? 'headless capability failed', code: classifyDispatchFailure(outcome.error).code, retryable: classifyDispatchFailure(outcome.error).retryable });
			}, (error: unknown) => {
				if (!pending.has(job.id)) return;
				clear(job.id);
				reportResult({ id: job.id, ok: false, error: error instanceof Error ? error.message : String(error), code: 'capability-failed', retryable: false });
			});
			return decision;
		}
		const correlationId = `${job.id}#${++seq}`;
		pending.set(job.id, { workerId: decision.workerId, capability: job.capability });
		const timer = setTimeout(() => {
			if (!pending.has(job.id)) return;
			clear(job.id);
			log(`job ${job.id} timed out waiting for ${decision.workerId}`);
			reportResult({ id: job.id, ok: false, error: `window ${decision.windowId} did not answer ${job.capability} within ${timeoutMs}ms`, code: 'reaped', retryable: true });
		}, timeoutMs);
		timers.set(job.id, timer);
		try {
			deps.send(decision.windowId, { id: job.id, capability: job.capability, args: job.args, correlationId });
		} catch (error) {
			clear(job.id);
			const message = error instanceof Error ? error.message : String(error);
			log(`job ${job.id} send to ${decision.windowId} failed: ${message}`);
			reportResult({ id: job.id, ok: false, error: `dispatch to ${decision.windowId} failed: ${message}`, code: 'window-closing', retryable: true });
		}
		return decision;
	}

	/** Accept a renderer result; only the worker that took the job may settle it. */
	function acceptResult(workerId: string | undefined, payload: unknown): { ok: boolean; error?: string } {
		if (payload === null || typeof payload !== 'object') return { ok: false, error: 'result payload must be an object' };
		const body = payload as { id?: unknown; ok?: unknown; value?: unknown; error?: unknown };
		if (typeof body.id !== 'string' || body.id.length === 0) return { ok: false, error: 'result id is required' };
		const entry = pending.get(body.id);
		if (entry === undefined) return { ok: false, error: 'unknown or expired job id' };
		if (workerId !== undefined && workerId !== entry.workerId) {
			log(`job ${body.id} result from ${workerId} rejected (expected ${entry.workerId})`);
			return { ok: false, error: 'workerId mismatch' };
		}
		clear(body.id);
		const result: DshCapabilityResult = body.ok === true
			? { id: body.id, ok: true, value: body.value ?? null }
			: (() => { const c = classifyDispatchFailure(typeof body.error === 'string' && body.error.length > 0 ? body.error : 'capability failed'); return { id: body.id, ok: false, error: typeof body.error === 'string' && body.error.length > 0 ? body.error : 'capability failed', code: c.code, retryable: c.retryable } })();
		reportResult(result);
		return { ok: true };
	}

	function snapshot() {
		return { pending: pending.size };
	}

	/** AO-17 P1: a window was destroyed while jobs were in flight — fail them now (plan 33 §6.2 window-closing) instead of waiting for the timeout. */
	function windowClosed(windowId: string): number {
		// Pending workerIds are the dispatch window ids (dshMainService: `win:<id>`); callers may pass the raw id.
		const workerId = windowId.startsWith('win:') ? windowId : `win:${windowId}`;
		let failed = 0;
		for (const [id, entry] of [...pending]) {
			if (entry.workerId !== workerId && entry.workerId !== windowId) continue;
			clear(id);
			failed++;
			log(`job ${id} failed: window ${windowId} closed before answering ${entry.capability}`);
			reportResult({ id, ok: false, error: `window-closing: window ${windowId} closed before answering ${entry.capability}`, code: 'window-closing', retryable: true });
		}
		return failed;
	}

	return { dispatch, acceptResult, snapshot, windowClosed };
}
