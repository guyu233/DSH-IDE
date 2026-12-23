/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ILogService } from '../../log/common/log.js';
import { IEnvironmentMainService } from '../../environment/electron-main/environmentMainService.js';
import { IWindowsMainService } from '../../windows/electron-main/windows.js';
import { ICodeWindow } from '../../window/electron-main/window.js';
import { DSH_IDE_NOTIFY_SURFACE_CLOSED, IDshIdeCapabilityJob, IDshIdeCapabilityResult, IDshIdeNotifyEvent, IDshLaunchResult, IDshMainService, IDshStatus } from '../common/dshProtocol.js';
import { dshLink } from './dshLink.js';

/**
 * Chrome-side EditorPeer client (status / raw request / launch / capability inbox).
 * Session CRUD stays inside the official DSH client — not duplicated here.
 */
export class DshMainService implements IDshMainService {

	declare readonly _serviceBrand: undefined;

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
				this.reportWindow(window, 'ready', { rendererPid: window.win ? window.win.webContents.getOSProcessId() : null });
				const win = window.win;
				if (win) {
					win.on('focus', () => this.reportWindow(window, 'focus'));
					win.on('blur', () => this.reportWindow(window, 'blur'));
				}
			});
			windowsMainService.onDidDestroyWindow?.(window => {
				this.reportWindow(window, 'closed');
			});
		} catch (error) {
			this.logService.trace(`[dsh] window reporting unavailable: ${error instanceof Error ? error.message : String(error)}`);
		}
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
