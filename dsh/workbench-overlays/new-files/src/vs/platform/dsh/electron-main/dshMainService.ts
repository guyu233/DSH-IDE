/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ILogService } from '../../log/common/log.js';
import { IEnvironmentMainService } from '../../environment/electron-main/environmentMainService.js';
import { IWindowsMainService } from '../../windows/electron-main/windows.js';
import { ICodeWindow } from '../../window/electron-main/window.js';
import { DSH_BUFFERS_SNAPSHOT_CHANNEL, DSH_CAPABILITY_DISPATCH_CHANNEL, DSH_IDE_NOTIFY_EXPECTED_EXIT, DSH_IDE_NOTIFY_SURFACE_CLOSED, IDshIdeCapabilityJob, IDshIdeCapabilityResult, IDshIdeNotifyEvent, IDshLaunchResult, IDshMainService, IDshStatus } from '../common/dshProtocol.js';
import { DshDispatchWindow, DshDispatchedJob, createDshCapabilityDispatcher } from './dshCapabilityDispatcher.js';
import { createDshHeadlessExecutor, mergeDshBuffersSnapshot, normalizeDshBuffersSnapshot, pickDshBuffersSnapshot, type DshBuffersSnapshot } from './dshHeadlessCore.js';
import { createDshBackgroundLifecycle, createDshQuitNotifier, decideAutoOpenWindow } from './dshBackgroundLifecycle.js';
import { app, ipcMain } from 'electron';
import { execFile } from 'node:child_process';
import { readFileSync, unwatchFile, watchFile } from 'node:fs';
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createDshLshHost, parseDshLshLanguages, parseRuntimeLshSettings, resolveDshLshTable, type DshLshLanguageEntry } from './dshLshClient.js';
import { reportDshProcessExit, reportDshProcessSpawn } from './dshProcessReport.js';

/** AO-17 P2: read a positive finite number setting from the launcher env (undefined when absent/invalid). */
function lshEnvNumber(name: string): number | undefined { const raw = process.env[name]; if (typeof raw !== 'string' || raw.trim() === '') return undefined; const n = Number(raw); return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined; }
import { dshLink } from './dshLink.js';

/**
 * Chrome-side EditorPeer client (status / raw request / launch / capability inbox).
 * Session CRUD stays inside the official DSH client — not duplicated here.
 */
export class DshMainService implements IDshMainService {

	declare readonly _serviceBrand: undefined;
	private capabilityDispatcher: ReturnType<typeof createDshCapabilityDispatcher> | undefined;
	private dispatchLoopGeneration = 0;
	private readonly workerReady = new Set<string>();
	private backgroundLifecycle: ReturnType<typeof createDshBackgroundLifecycle> | undefined;
	/** AO-17 P1 batch 18: `backgroundAutoOpenWindow` setting (default on; DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW=0 disables). */
	private readonly backgroundAutoOpenWindow: boolean = process.env.DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW !== '0';
	private lshHostInstance: ReturnType<typeof createDshLshHost> | undefined;
	/** AO-17 P2 batch 32 (plan 33 §5.1): last workspace reported per window id, so a folder/workspace switch is reported as `workspace-changed`. */
	private readonly reportedWorkspace = new Map<number, string | null>();
	/** AO-17 P2 batch 32: windows whose BrowserWindow close listener is already attached (ready fires again on enter-workspace). */
	private readonly closeHooked = new WeakSet<object>();
	/** AO-17 P2 batch 31: the live LSP table; a Host-published runtime settings file may replace it (plan 33 §7.2). */
	private lshCustomTable: DshLshLanguageEntry[] = parseDshLshLanguages(process.env.DSH_IDE_LSH_LANGUAGES);
	/** AO-17 P1 batch 24: editor-buffer snapshots persisted before the last window closes, one bucket per workspace (plan 33 ide.buffers). */
	private buffersSnapshots: Record<string, unknown[]> | null = null;
	private static readonly BUFFERS_SNAPSHOT_FILE = 'dsh-ide-buffers-snapshot.json';

	/** AO-17 P1 batch 24: persist the renderer-supplied open-editor list under its own workspace; never clobbers another workspace's bucket. */
	async saveBuffersSnapshot(payload: unknown): Promise<void> {
		const list = Array.isArray(payload) ? payload : (payload !== null && typeof payload === 'object' && Array.isArray((payload as { buffers?: unknown[] }).buffers) ? (payload as { buffers: unknown[] }).buffers : null);
		if (list === null) return;
		const workspace = payload !== null && typeof payload === 'object' && !Array.isArray(payload) ? (payload as { workspace?: unknown }).workspace : undefined;
		const existing = await this.loadBuffersSnapshots();
		const merged = mergeDshBuffersSnapshot(existing, workspace, payload);
		this.buffersSnapshots = { ...merged.byWorkspace };
		try { await writeFile(join(app.getPath('userData'), DshMainService.BUFFERS_SNAPSHOT_FILE), JSON.stringify(merged), 'utf8'); } catch (error) { this.logService.trace(`[dsh] buffers snapshot write failed: ${error instanceof Error ? error.message : String(error)}`); }
	}
	private async loadBuffersSnapshots(): Promise<DshBuffersSnapshot> {
		if (this.buffersSnapshots !== null) return { version: 2, byWorkspace: this.buffersSnapshots };
		try { const raw = await readFile(join(app.getPath('userData'), DshMainService.BUFFERS_SNAPSHOT_FILE), 'utf8'); const doc = normalizeDshBuffersSnapshot(JSON.parse(raw)); this.buffersSnapshots = { ...doc.byWorkspace }; return doc; } catch { /* no snapshot yet */ }
		return { version: 2, byWorkspace: {} };
	}
	private async readBuffersSnapshot(workspace?: string): Promise<unknown[] | null> {
		const doc = await this.loadBuffersSnapshots();
		return pickDshBuffersSnapshot(doc, workspace);
	}

	constructor(
		@ILogService private readonly logService: ILogService,
		@IEnvironmentMainService environmentMainService: IEnvironmentMainService,
		@IWindowsMainService windowsMainService: IWindowsMainService,
	) {
		// DSH-IDE ROOM: the IDE owns the fact that its surface is gone, the Host
		// persists it for `startupWindow: last`. Process exit alone is not enough —
		// on macOS the app outlives its last window. Main-process lifetime is the
		// intended lifetime of this subscription.
		if (environmentMainService.args['dsh-parent-pid']) {
			windowsMainService.onDidChangeWindowsCount(event => {
				if (event.newCount !== 0) {
					return;
				}
				void dshLink.notifyIde({ kind: DSH_IDE_NOTIFY_SURFACE_CLOSED }).catch(error => {
					this.logService.trace(`[dsh] surface close notify failed: ${error instanceof Error ? error.message : String(error)}`);
				});
			});
			// AO-17 P0: per-window registry — IDE main is the only owner of BrowserWindow
			// identity, so the lifecycle is reported here (C1 windowEvent). Failures are
			// traced only: a missing Host registry (older Host / no IDE) must not break windows.
			this.watchWindows(windowsMainService);
			// AO-17 P0 (plan 33 §5.3): IDE main is the SINGLE inbox consumer. Jobs are routed
			// to one renderer window (win:<id> workerId) or the future headless executor.
			this.startCapabilityDispatch(windowsMainService);
			// AO-17 P1 crash recovery (renderer): allow windowImpl's PROCESS_GONE branch (overlay patch 904)
			// to auto-rebuild the crashed window instead of only showing the stock Reopen/Close dialog.
			(globalThis as { __DSH_IDE_RENDERER_RECOVERY__?: boolean }).__DSH_IDE_RENDERER_RECOVERY__ = true;
			// AO-17 P1 (model B / plan 33 §6.2): windowless background core — the last window closing must
			// not quit the IDE main while the Host is alive and the background core is enabled.
			const backgroundIdleMs = lshEnvNumber('DSH_IDE_BACKGROUND_IDLE_MS'); // AO-17 P1 batch 17: optional Host-config idle window (ms); default 30 min in the lifecycle.
			this.backgroundLifecycle = createDshBackgroundLifecycle({
				quit: () => app.quit(),
				setKeepAlive: (on) => { (globalThis as { __DSH_IDE_KEEP_BACKGROUND__?: boolean }).__DSH_IDE_KEEP_BACKGROUND__ = on; },
				...(backgroundIdleMs !== undefined ? { idleMs: backgroundIdleMs } : {}),
			});
			windowsMainService.onDidChangeWindowsCount(event => {
				if (event.newCount > 0) {
					this.disposeLsh(); // AO-17 P2: a window is back — the renderer path owns diagnostics/format; drop the windowless language servers.
					this.backgroundLifecycle?.windowOpened();
				} else this.backgroundLifecycle?.windowClosed(event.newCount);
			});
			// AO-17 P1: an explicit app.quit() (menu / tray / Host) fires before-quit — clear keep-alive
			// and stop the idle timer so the quit is never vetoed by the windowless core.
			// AO-17 P1 batch 25: the Host notify is async — Electron does not await `before-quit` listeners, so fire-and-forget
			// lost the expected.exit note (quit raced the fetch). Defer the quit once (preventDefault), await the notify up to a bound, then re-quit.
			const quitNotifier = createDshQuitNotifier({
				notify: () => dshLink.notifyIde({ kind: DSH_IDE_NOTIFY_EXPECTED_EXIT }),
				quit: () => app.quit(),
				onError: (error) => this.logService.trace(`[dsh] expected-exit notify failed: ${error instanceof Error ? error.message : String(error)}`),
			});
			app.on('before-quit', (event) => {
				this.disposeLsh(); this.backgroundLifecycle?.onQuitRequested();
				if (quitNotifier.beforeQuit()) event.preventDefault(); // deferred: notify → then app.quit() again (let through on the second pass)
			});
			// AO-17 P1 (plan 33 ide.buffers): the renderer hands over its open dirty-buffer list before its window shuts down;
			// the windowless ide.buffers handler reads that persisted snapshot (stale:true).
			ipcMain.on(DSH_BUFFERS_SNAPSHOT_CHANNEL, (_event, payload: unknown) => { void this.saveBuffersSnapshot(payload); });
			// AO-17 P2 batch 31: `lsh.*` settings hot-apply — the Host rewrites DSH_IDE_RUNTIME_SETTINGS on change (plan 33 §7.3).
			this.watchRuntimeLshSettings();
		}
	}


	/** AO-17 P2: windowless language-service host (lazy; spawns the bundled JSON server with ELECTRON_RUN_AS_NODE). */
	private lshHost(): ReturnType<typeof createDshLshHost> {
		if (this.lshHostInstance !== undefined) return this.lshHostInstance;
		const appRoot = (() => { try { return app.getAppPath(); } catch { return undefined; } })() as string | undefined;
		// AO-17 P2 batch 29: operator-configured LSP table (plan 33 §7.2) from the Host `lshLanguages` setting; checked before the built-in table.
		// AO-17 P2 batch 31: read through this.lshCustomTable so a runtime settings document can replace it in place.
		this.lshHostInstance = createDshLshHost({
			// AO-17 P2 batch 43 (plan 33 §7.2「可配置 LSP 表：… + workspace 根标记」): pass the job workspace so table entries with rootMarkers are gated on a marker existing under that root.
			resolveServer: (path: string, workspace?: string) => {
				const custom = resolveDshLshTable(this.lshCustomTable, path, appRoot, workspace !== undefined ? { workspaceRoot: workspace } : undefined);
				if (custom !== undefined) return custom;
				if (appRoot === undefined) return undefined;
				if (/\.json$/i.test(path)) return { script: `${appRoot}/extensions/json-language-features/server/dist/node/jsonServerMain.js`, languageId: 'json' };
				// AO-17 P2 batch 37 (plan 33 §7.2): JSONC is served by the JSON server with languageId jsonc (comments allowed, trailing comma is a warning).
				if (/\.jsonc$/i.test(path)) return { script: `${appRoot}/extensions/json-language-features/server/dist/node/jsonServerMain.js`, languageId: 'jsonc' };
				// CSS: verified against the bundled cssServerMain (property value expected). HTML server answered 0 diagnostics without initializationOptions — not mapped until that is verified.
				if (/\.css$/i.test(path)) return { script: `${appRoot}/extensions/css-language-features/server/dist/node/cssServerMain.js`, languageId: 'css' };
				// AO-17 P2 batch 37 (plan 33 §7.2): SCSS / LESS use the CSS server with their own languageId (validate reply in workspace/configuration, see dshLshClient).
				if (/\.scss$/i.test(path)) return { script: `${appRoot}/extensions/css-language-features/server/dist/node/cssServerMain.js`, languageId: 'scss' };
				if (/\.less$/i.test(path)) return { script: `${appRoot}/extensions/css-language-features/server/dist/node/cssServerMain.js`, languageId: 'less' };
				// HTML: only embedded <style>/<script> content is validated (the html language service has no standalone HTML syntax validation); needs css validate reply in workspace/configuration (see dshLshClient).
				if (/\.html?$/i.test(path)) return { script: `${appRoot}/extensions/html-language-features/server/dist/node/htmlServerMain.js`, languageId: 'html' };
				// TS/JS: the bundled TypeScript tsserver is not an LSP server; dshLshClient has a line-JSON tsserver adapter (diagnostics only; format unsupported → typed error).
				if (/\.(ts|tsx|js|jsx)$/i.test(path)) return { script: `${appRoot}/extensions/node_modules/typescript/lib/tsserver.js`, languageId: 'typescript', args: ['--disableAutomaticTypingAcquisition'], protocol: 'tsserver' };
				return undefined;
			},
			env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
			// AO-17 P2: optional lsh.* settings arrive as DSH_IDE_LSH_* env stamped by the Host launcher; invalid values fall back to the defaults.
			...(lshEnvNumber('DSH_IDE_LSH_IDLE_MS') !== undefined ? { idleMs: lshEnvNumber('DSH_IDE_LSH_IDLE_MS') } : {}),
			...(lshEnvNumber('DSH_IDE_LSH_MAX_SERVERS') !== undefined ? { maxServers: lshEnvNumber('DSH_IDE_LSH_MAX_SERVERS') } : {}),
			...(lshEnvNumber('DSH_IDE_LSH_STARTUP_TIMEOUT_MS') !== undefined ? { startupTimeoutMs: lshEnvNumber('DSH_IDE_LSH_STARTUP_TIMEOUT_MS') } : {}),
			// AO-17 P2 batch 30: stuck-call watchdog (ms) for the pool; invalid/absent falls back to the 60 s default.
			...(lshEnvNumber('DSH_IDE_LSH_WATCHDOG_MS') !== undefined ? { watchdogMs: lshEnvNumber('DSH_IDE_LSH_WATCHDOG_MS') } : {}),
			// AO-17 P2 batch 36: diagnostics budget (plan 33 §6 lsh.diagnosticQuietMs / lsh.diagnosticMaxMs); invalid/absent falls back to the 180 ms / 2500 ms defaults.
			...(lshEnvNumber('DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS') !== undefined ? { diagnosticQuietMs: lshEnvNumber('DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS') } : {}),
			...(lshEnvNumber('DSH_IDE_LSH_DIAGNOSTIC_MAX_MS') !== undefined ? { diagnosticMaxMs: lshEnvNumber('DSH_IDE_LSH_DIAGNOSTIC_MAX_MS') } : {}),
			// AO-17 P2 batch 26: every language-server child (LSP or tsserver) is registered in the Host process registry (W2 D1 channel).
			onProcess: (event) => { if (event.kind === 'spawn') reportDshProcessSpawn('lsh', event.pid, event.label); else reportDshProcessExit(event.pid); },
		});
		return this.lshHostInstance;
	}
	/**
	 * AO-17 P2: stop the windowless language server (called on explicit quit / window restore).
	 * AO-17 P2 batch 44 (plan 33 §8.3 `lsh/shutdown()` / §7.4 window-reopen reclaim): use the graceful pool shutdown
	 * (LSP `shutdown` request + `exit` notification, bounded by grace) instead of the synchronous kill-only dispose().
	 * The instance is detached first so a concurrent lshHost() call starts a fresh pool; shutdown() flips its own
	 * disposed flag synchronously, so no late call can respawn into the retired pool. Before-quit already defers the
	 * quit (createDshQuitNotifier, 500 ms bound) which gives the grace window time to complete.
	 */
	private disposeLsh(): void { const host = this.lshHostInstance; this.lshHostInstance = undefined; if (host === undefined) return; try { void host.shutdown?.(500)?.catch?.(() => undefined); } catch { /* shutting down must never throw */ } }
	/**
	 * AO-17 P2 batch 30: apply runtime `lsh.*` setting changes to the live pool without a relaunch (plan 33 §7.3).
	 * No host created yet → nothing to update (the next lazy create reads the stamped env). Invalid values are refused
	 * with a typed error and leave the pool unchanged.
	 */
	reconfigureLsh(patch: { idleMs?: number | null; maxServers?: number | null; startupTimeoutMs?: number | null; watchdogMs?: number | null }): { ok: boolean; error?: string } {
		if (this.lshHostInstance === undefined) return { ok: true };
		return this.lshHostInstance.reconfigure(patch);
	}
	/** AO-17 P2 batch 30: pool observability (sizes, limits, reaped-stuck count); null before the first lazy host. */
	lshStats(): ReturnType<ReturnType<typeof createDshLshHost>['stats']> | null {
		return this.lshHostInstance?.stats() ?? null;
	}
	/**
	 * AO-17 P2 batch 31: apply one Host-published runtime settings document to the live pool (plan 33 §7.3).
	 * A malformed document is refused with a typed error and changes nothing; the LSP table and the pool limits
	 * are updated in place, so a settings change no longer needs an IDE relaunch.
	 */
	applyRuntimeLshSettings(raw: string | undefined): { ok: boolean; error?: string } {
		const parsed = parseRuntimeLshSettings(raw);
		if (!parsed.ok) {
			this.logService.trace(`[dsh] runtime lsh settings ignored: ${parsed.error}`);
			return { ok: false, error: parsed.error };
		}
		if (parsed.languages !== undefined) this.lshCustomTable = parsed.languages;
		const limits: Record<string, number | null> = { ...parsed.patch };
		for (const key of parsed.clear) limits[key] = null;
		const hasLimits = Object.keys(limits).length > 0;
		if (hasLimits && this.lshHostInstance !== undefined) {
			const applied = this.lshHostInstance.reconfigure(limits);
			if (!applied.ok) {
				this.logService.trace(`[dsh] runtime lsh settings refused: ${applied.error ?? 'unknown'}`);
				return applied;
			}
		}
		this.logService.trace(`[dsh] runtime lsh settings applied limits=${hasLimits ? JSON.stringify(limits) : '(none)'} languages=${parsed.languages === undefined ? '(unchanged)' : parsed.languages.length}`);
		return { ok: true };
	}
	/**
	 * AO-17 P2 batch 31: watch the Host-published runtime settings file (`DSH_IDE_RUNTIME_SETTINGS`).
	 * Read once at startup (a change made while the IDE was closed still applies) and then on every rewrite.
	 * `fs.watchFile` polling is used because the Host writes atomically via rename, which does not reliably
	 * emit `fs.watch` events on every platform.
	 */
	private watchRuntimeLshSettings(): void {
		const stamped = process.env.DSH_IDE_RUNTIME_SETTINGS;
		if (typeof stamped !== 'string' || stamped.trim() === '') return;
		const file = stamped.trim();
		const apply = (): void => {
			try { this.applyRuntimeLshSettings(readFileSync(file, 'utf8')); }
			catch (error) { this.logService.trace(`[dsh] runtime lsh settings read failed: ${error instanceof Error ? error.message : String(error)}`); }
		};
		apply();
		try {
			watchFile(file, { interval: 500 }, () => apply());
			app.once('will-quit', () => { try { unwatchFile(file); } catch { /* ignore */ } });
		} catch (error) {
			this.logService.trace(`[dsh] runtime lsh settings watch failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	/** Report one BrowserWindow lifecycle event to the Host registry; never throws. */
	private reportWindow(window: ICodeWindow, type: string, extra: Record<string, unknown> = {}): void {
		try {
			const opened = window.openedWorkspace as { uri?: { fsPath?: string }, configPath?: { fsPath?: string } } | undefined;
			const workspace = opened?.uri?.fsPath ?? opened?.configPath?.fsPath ?? null;
			void dshLink.reportWindowEvent({ type, windowId: `win:${window.id}`, workspace, ...extra }).catch(error => {
				this.logService.trace(`[dsh] window event ${type} failed: ${error instanceof Error ? error.message : String(error)}`);
			});
		} catch (error) {
			this.logService.trace(`[dsh] window event ${type} skipped: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	private watchWindows(windowsMainService: IWindowsMainService): void {
		try {
			windowsMainService.onDidOpenWindow?.(window => {
				this.reportWindow(window, 'opened', { focused: !!window.win && window.win.isFocused() });
			});
			windowsMainService.onDidSignalReadyWindow?.(window => {
				// AO-17 P2 batch 32 (plan 33 §5.1): `workspace-changed` — ready fires again when the window enters another workspace; report only on change.
				const openedNow = window.openedWorkspace as { uri?: { fsPath?: string }, configPath?: { fsPath?: string } } | undefined;
				const wsNow = openedNow?.uri?.fsPath ?? openedNow?.configPath?.fsPath ?? null;
				const wsBefore = this.reportedWorkspace.get(window.id);
				const isWorkspaceSwitch = wsBefore !== undefined && wsBefore !== wsNow;
				this.reportedWorkspace.set(window.id, wsNow);
				this.reportWindow(window, isWorkspaceSwitch ? 'workspace-changed' : 'ready', { rendererPid: window.win ? window.win.webContents.getOSProcessId() : null });
				const win = window.win;
				if (win) {
					win.on('focus', () => this.reportWindow(window, 'focus'));
					win.on('blur', () => this.reportWindow(window, 'blur'));
					// AO-17 P2 batch 32 (plan 33 §5.1): `closing` — reported when the BrowserWindow starts to close (before destroyed).
					if (!this.closeHooked.has(win)) {
						this.closeHooked.add(win);
						win.on('close', () => { if (!win.isDestroyed()) this.reportWindow(window, 'closing'); });
					}
				}
			});
			windowsMainService.onDidDestroyWindow?.(window => {
				this.workerReady.delete(`win:${window.id}`);
				this.capabilityDispatcher?.windowClosed(String(window.id));
				this.reportedWorkspace.delete(window.id);
				this.reportWindow(window, 'closed');
			});
		} catch (error) {
			this.logService.trace(`[dsh] window reporting unavailable: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	/** AO-17 P0: windows that can accept a dispatched capability job (ready + live BrowserWindow). */
	private readyDispatchWindows(windowsMainService: IWindowsMainService): DshDispatchWindow[] {
		const out: DshDispatchWindow[] = [];
		for (const window of windowsMainService.getWindows()) {
			if (!window.win || !window.isReady) continue;
			const opened = window.openedWorkspace as { uri?: { fsPath?: string }, configPath?: { fsPath?: string } } | undefined;
			out.push({
				windowId: `win:${window.id}`,
				workspace: opened?.uri?.fsPath ?? opened?.configPath?.fsPath ?? null,
				focused: !!window.win && window.win.isFocused(),
			});
		}
		return out;
	}

	private sendToWindow(windowsMainService: IWindowsMainService, windowId: string, job: DshDispatchedJob): void {
		const target = windowsMainService.getWindows().find((w) => `win:${w.id}` === windowId);
		if (!target || !target.win) throw new Error(`target window ${windowId} is gone`);
		target.send(DSH_CAPABILITY_DISPATCH_CHANNEL, job);
	}

	/** Renderer → main: this window can accept dispatched jobs (workerId = win:<id>). */
	noteWorkerReady(workerId: string): void {
		if (typeof workerId === 'string' && workerId.length > 0) this.workerReady.add(workerId);
	}

	/** Renderer → main: result of one dispatched job (workerId checked by the dispatcher). */
	acceptCapabilityResult(workerId: string, payload: unknown): { ok: boolean; error?: string } {
		if (!this.capabilityDispatcher) return { ok: false, error: 'capability dispatcher not started' };
		return this.capabilityDispatcher.acceptResult(workerId, payload);
	}

	private startCapabilityDispatch(windowsMainService: IWindowsMainService): void {
		const headlessExecutor = createDshHeadlessExecutor({
			runGit: (args, cwd) => new Promise((resolve) => {
				execFile('git', args, { cwd, timeout: 8_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
					const code = error === null ? 0 : (typeof (error as { code?: unknown }).code === 'number' ? (error as { code: number }).code : 1);
					resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') + (error !== null && stderr.length === 0 ? error.message : ''), code });
				});
			}),
			runRg: (args, cwd) => new Promise((resolve) => {
				// AO-17 P1: resolved lazily; the same module workbench uses (rg.exe ships under node_modules.asar.unpacked).
				let rgPathPromise: Promise<string> | undefined = (this as { __dshRgPath?: Promise<string> }).__dshRgPath;
				if (rgPathPromise === undefined) {
					rgPathPromise = import('@vscode/ripgrep-universal').then((m: { rgPath: string }) => m.rgPath.replace(/\bnode_modules\.asar\b/, 'node_modules.asar.unpacked'));
					(this as { __dshRgPath?: Promise<string> }).__dshRgPath = rgPathPromise;
				}
				rgPathPromise.then((rgPath) => {
					execFile(rgPath, args, { cwd, timeout: 10_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
						const code = error === null ? 0 : (typeof (error as { code?: unknown }).code === 'number' ? (error as { code: number }).code : 1);
						resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') + (error !== null && stderr.length === 0 ? error.message : ''), code });
					});
				}, (error) => resolve({ stdout: '', stderr: error instanceof Error ? error.message : String(error), code: 1 }));
			}),
			// AO-17 P2 batch 20: a live port — the windowless language-service host is disposed when a window returns (disposeLsh)
			// and is lazily re-created after the last window closes again; a captured instance would stay disposed forever.
			lsh: {
				diagnostics: (workspace, path, text, timeoutMs) => this.lshHost().diagnostics(workspace, path, text, timeoutMs),
				format: (workspace, path, text, timeoutMs) => this.lshHost().format(workspace, path, text, timeoutMs),
				cachedDiagnostics: (workspace) => this.lshHost().cachedDiagnostics(workspace),
				notifyWatchedFiles: (workspace, changes) => this.lshHost().notifyWatchedFiles?.(workspace, changes) ?? 0,
			},
			files: {
				read: async (absolutePath) => { try { return await readFile(absolutePath, 'utf8'); } catch { return null; } },
				// AO-17 P2 batch 41 (plan 33 §7.3 格式化「原子写回」): write a sibling temp file, then rename over the target, so an interrupted format can never leave a truncated file. On any failure the temp is removed and the original stays untouched.
				write: async (absolutePath, text) => { const temp = `${absolutePath}.${process.pid}.${Date.now()}.${Math.floor(Math.random() * 1e9)}.tmp`; try { await writeFile(temp, text, 'utf8'); await rename(temp, absolutePath); return { ok: true }; } catch (error) { try { await unlink(temp); } catch { /* temp may not exist */ } return { ok: false, error: error instanceof Error ? error.message : String(error) }; } },
				// AO-17 P1 batch 16: windowless ide.statPath — stat inside the workspace (missing on any fs error).
				stat: async (absolutePath) => { try { const s = await stat(absolutePath); return s.isDirectory() ? 'folder' as const : 'file' as const; } catch { return 'missing' as const; } },
			},
			// AO-17 P1: renderer-persisted editor buffers snapshot (read by windowless ide.buffers).
			buffers: { read: (workspace?: string) => this.readBuffersSnapshot(workspace) },
		});
		const dispatcher = createDshCapabilityDispatcher({
			windows: () => this.readyDispatchWindows(windowsMainService),
			send: (windowId, job) => this.sendToWindow(windowsMainService, windowId, job),
			report: (result) => dshLink.reportCapabilityResult({ id: result.id, ok: result.ok, value: result.value, error: result.error, ...(result.code !== undefined ? { code: result.code } : {}), ...(result.retryable !== undefined ? { retryable: result.retryable } : {}) }),
			log: (message) => this.logService.trace(`[dsh] capability: ${message}`),
			// AO-17 P1: windowless activity keeps the background core alive (idle timer restarts).
			headless: (job) => {
				// AO-17 P1 batch 17: an in-flight headless job pins the windowless core — the idle timer never reaps while work > 0.
				this.backgroundLifecycle?.activity();
				this.backgroundLifecycle?.beginWork();
				const settle = (): void => { this.backgroundLifecycle?.endWork(); };
				try {
					return headlessExecutor.execute({ id: job.id, capability: job.capability, args: job.args, target: job.target }).then((outcome) => { settle(); return outcome; }, (error) => { settle(); throw error; });
				} catch (error) { settle(); throw error; }
			},
		});
		this.capabilityDispatcher = dispatcher;
		const generation = ++this.dispatchLoopGeneration;
		void (async () => {
			while (generation === this.dispatchLoopGeneration) {
				// AO-17 P1: the headless executor can serve required:'headless' jobs without any
				// renderer worker, so main polls even when no window has announced readiness yet.
				// Jobs that need a window still get a typed error from the dispatcher.
				try {
					const job = await dshLink.pollCapability(25_000);
					if (generation !== this.dispatchLoopGeneration) return;
					if (job === null) continue;
					const decision = dispatcher.dispatch(job as DshDispatchedJob);
					// AO-17 P1 batch 18: windowless UI job → auto-open the target workspace window in the background (plan 33 §5.4/§6.2).
					// Policy is the pure decideAutoOpenWindow(): only a typed `no-window`, windowless state (never after explicit quit) and the setting on.
					const autoOpen = decideAutoOpenWindow({
						decisionKind: decision.kind,
						errorCode: decision.kind === 'error' ? decision.code : undefined,
						capability: job.capability,
						workspace: job.target?.workspace,
						backgroundState: this.backgroundLifecycle?.state() ?? 'ready',
						autoOpenEnabled: this.backgroundAutoOpenWindow,
					});
					if (autoOpen.open) {
						void dshLink.launch(autoOpen.workspace, { focus: false }).then((r) => {
							if (!r.ok) this.logService.trace(`[dsh] auto-open for ${job.capability} failed: ${r.error ?? 'unknown'}`);
						}, (error: unknown) => this.logService.trace(`[dsh] auto-open for ${job.capability} failed: ${error instanceof Error ? error.message : String(error)}`));
					}
				} catch (error) {
					if (generation !== this.dispatchLoopGeneration) return;
					this.logService.trace(`[dsh] capability poll failed: ${error instanceof Error ? error.message : String(error)}`);
					await new Promise<void>((resolve) => setTimeout(resolve, 2_000));
				}
			}
		})();
	}

	async status(): Promise<IDshStatus> {
		const status = await dshLink.status();
		if (!status.reachable) {
			this.logService.trace(`[dsh] unreachable: ${status.detail ?? 'unknown'}`);
		}
		return status;
	}

	async request(method: string, args: unknown, timeoutMs?: number): Promise<unknown> {
		return dshLink.request(method, args, timeoutMs);
	}

	async launch(workspacePath?: string): Promise<IDshLaunchResult> {
		return dshLink.launch(workspacePath);
	}

	async pollCapability(timeoutMs?: number): Promise<IDshIdeCapabilityJob | null> {
		return dshLink.pollCapability(timeoutMs);
	}

	async reportCapabilityResult(result: IDshIdeCapabilityResult): Promise<void> {
		return dshLink.reportCapabilityResult(result);
	}

	async notifyIde(event: IDshIdeNotifyEvent): Promise<void> {
		return dshLink.notifyIde(event);
	}
}
