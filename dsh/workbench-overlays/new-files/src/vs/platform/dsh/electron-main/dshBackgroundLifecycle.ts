/*--------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * AO-17 P1 (model B) — windowless background lifecycle (plan 33 §6.2), pure state machine.
 *
 *  stopped → starting → ready(windows: N) → windowless(background) → reaping → stopped
 *
 * Closing the last window does NOT quit the IDE main while the background core is enabled:
 * the main process keeps polling the Host inbox and the headless executor keeps serving
 * `required:'headless'` / fallback jobs. After `idleMs` without any window or job the core
 * reaps itself (and allows the normal Electron quit). An explicit quit always quits.
 *
 * The Electron side is injected (quit / setKeepAlive / timers) so offline probes drive it.
 */

export interface DshBackgroundLifecyclePorts {
	/** Ask Electron to quit (window-all-closed normal path when no keep-alive is set). */
	quit: () => void;
	/** Toggle the global that lets lifecycleMainService skip app.quit() on window-all-closed. */
	setKeepAlive: (on: boolean) => void;
	/** Default idle window before reaping; 30 minutes per plan 33 §6.2. */
	idleMs?: number;
	now?: () => number;
}

export type DshBackgroundState = 'ready' | 'windowless' | 'reaping' | 'stopped';

export interface DshBackgroundLifecycle {
	/** A window was opened/ready: leave the windowless state and cancel any idle timer. */
	windowOpened: () => void;
	/** A window closed: entering windowless only when this was the last one. */
	windowClosed: (remainingWindows: number) => void;
	/** Work arrived or completed (windowless activity) — restart the idle timer. */
	activity: () => void;
	/** Explicit quit (menu / app.quit): never keep the process alive. */
	explicitQuit: () => void;
	/** Electron `before-quit` hook: stop keeping the process alive without calling quit (idempotent). */
	onQuitRequested: () => void;
	/** AO-17 P1 batch 17: a headless job is in flight — the windowless core must not reap until it settles. */
	beginWork: () => void;
	/** End one in-flight job; the last one re-arms the idle timer while still windowless. */
	endWork: () => void;
	/** Current in-flight job count (diagnostics / probes). */
	inFlight: () => number;
	state: () => DshBackgroundState;
	dispose: () => void;
}

export function createDshBackgroundLifecycle(ports: DshBackgroundLifecyclePorts): DshBackgroundLifecycle {
	const idleMs = typeof ports.idleMs === 'number' && ports.idleMs >= 0 ? ports.idleMs : 30 * 60 * 1000;
	let state: DshBackgroundState = 'ready';
	let timer: ReturnType<typeof setTimeout> | undefined;
	let disposed = false;
	let work = 0 // AO-17 P1 batch 17: headless jobs in flight; the idle timer never reaps while work > 0.
	const clear = (): void => { if (timer !== undefined) { clearTimeout(timer); timer = undefined; } };
	const arm = (): void => {
		clear();
		if (idleMs === 0) return; // 0 = reap immediately on last window close
		timer = setTimeout(() => {
			timer = undefined;
			if (disposed || state !== 'windowless') return;
			if (work > 0) return // in-flight work keeps the windowless core alive; endWork re-arms the timer.
			state = 'reaping';
			ports.setKeepAlive(false);
			ports.quit();
		}, idleMs);
		const handle = timer as unknown as { unref?: () => void }; // Node timers expose unref; DOM typings do not declare it.
		if (typeof handle.unref === 'function') handle.unref();
	};
	return {
		windowOpened(): void {
			if (disposed || state === 'stopped') return;
			clear();
			state = 'ready';
			ports.setKeepAlive(false);
		},
		windowClosed(remainingWindows: number): void {
			if (disposed || state === 'stopped' || state === 'reaping') return;
			if (remainingWindows > 0) return;
			state = 'windowless';
			ports.setKeepAlive(true);
			if (idleMs === 0) { state = 'reaping'; ports.setKeepAlive(false); ports.quit(); return; }
			arm();
		},
		activity(): void {
			if (disposed || state !== 'windowless') return;
			arm();
		},
		beginWork(): void {
			if (disposed || state === 'stopped' || state === 'reaping') return;
			work += 1;
		},
		endWork(): void {
			if (work <= 0) return;
			work -= 1;
			if (work === 0 && state === 'windowless' && !disposed) arm();
		},
		inFlight: () => work,
		explicitQuit(): void {
			this.onQuitRequested();
			ports.quit();
		},
		onQuitRequested(): void {
			clear();
			state = 'stopped';
			ports.setKeepAlive(false);
		},
		state: () => state,
		dispose(): void {
			disposed = true;
			clear();
			if (state !== 'stopped') { state = 'stopped'; ports.setKeepAlive(false); }
		},
	};
}

/** AO-17 P1 batch 18: windowless UI job auto-open policy (plan 33 §5.4/§6.2). Pure. */
export interface DshAutoOpenInput {
	readonly decisionKind: 'window' | 'headless' | 'error';
	readonly errorCode?: string;
	readonly capability: string;
	readonly workspace?: string;
	/** Background lifecycle state at the time the job was dispatched. */
	readonly backgroundState: DshBackgroundState;
	/** `backgroundAutoOpenWindow` setting (plan 33 §6.2: default on). */
	readonly autoOpenEnabled: boolean;
}
export interface DshAutoOpenResult {
	readonly open: boolean;
	readonly workspace?: string;
	readonly focus: false;
	readonly reason: string;
}
/**
 * Decide whether a dispatched job that ended in a typed `no-window` error should auto-open a window in the background.
 * Only windowless UI jobs do (plan 33 §5.4): after the last window closed (`windowless`), the setting is on, and the
 * core was not explicitly quit (`stopped` never reopens). The window always launches with `focus:false`.
 */
export function decideAutoOpenWindow(input: DshAutoOpenInput): DshAutoOpenResult {
	const no = (reason: string): DshAutoOpenResult => ({ open: false, focus: false, reason });
	if (input.decisionKind !== 'error' || input.errorCode !== 'no-window') return no('not-a-windowless-ui-job');
	if (!input.autoOpenEnabled) return no('disabled-by-setting');
	if (input.backgroundState !== 'windowless') return no(input.backgroundState === 'stopped' ? 'explicitly-quit' : 'not-windowless');
	const ws = typeof input.workspace === 'string' && input.workspace.trim().length > 0 ? input.workspace.trim() : undefined;
	return { open: true, workspace: ws, focus: false, reason: ws === undefined ? 'auto-open-any' : 'auto-open-workspace' };
}

/** AO-17 P1 batch 25: bounded flush of the `expected.exit` Host notify during Electron `before-quit`. Pure, injectable ports. */
export interface DshQuitNotifierPorts {
	/** Post the expected-exit notify (IDE main → Host). May reject; must not throw synchronously. */
	readonly notify: () => Promise<void>;
	/** Called once the notify settled, timed out, or threw — performs the real `app.quit()`. */
	readonly quit: () => void;
	/** Max ms to wait for the notify before quitting anyway (default 500). */
	readonly timeoutMs?: number;
	readonly onError?: (error: unknown) => void;
}
export interface DshQuitNotifier {
	/** Electron `before-quit` handler: true → the caller must `event.preventDefault()` (quit deferred). */
	beforeQuit: () => boolean;
	/** True while a deferred quit is flushing the notify. */
	pending: () => boolean;
}
export function createDshQuitNotifier(ports: DshQuitNotifierPorts): DshQuitNotifier {
	const timeoutMs = typeof ports.timeoutMs === 'number' && Number.isFinite(ports.timeoutMs) && ports.timeoutMs > 0 ? Math.floor(ports.timeoutMs) : 500;
	let phase: 'idle' | 'waiting' | 'requit' = 'idle';
	return {
		beforeQuit(): boolean {
			if (phase === 'requit') { phase = 'idle'; return false; } // the real quit we scheduled: let it proceed
			if (phase === 'waiting') return true; // another quit request while flushing: still deferred
			phase = 'waiting';
			let settled = false;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const finish = (): void => {
				if (settled) return;
				settled = true;
				if (timer !== undefined) clearTimeout(timer);
				phase = 'requit';
				try { ports.quit(); } catch (error) { phase = 'idle'; ports.onError?.(error); }
			};
			timer = setTimeout(finish, timeoutMs);
			let pending: Promise<void>;
			try { pending = ports.notify(); } catch (error) { ports.onError?.(error); finish(); return true; }
			Promise.resolve(pending).then(finish, (error: unknown) => { ports.onError?.(error); finish(); });
			return true;
		},
		pending: () => phase === 'waiting',
	};
}
