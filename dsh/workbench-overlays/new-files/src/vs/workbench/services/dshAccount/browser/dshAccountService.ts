/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../base/common/uri.js';
import { Emitter } from '../../../../base/common/event.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { addDisposableListener } from '../../../../base/browser/dom.js';
import { localize } from '../../../../nls.js';
import { ILogService } from '../../../../platform/log/common/log.js';
import { INotificationService, Severity } from '../../../../platform/notification/common/notification.js';
import { IOpenerService } from '../../../../platform/opener/common/opener.js';
import { Action } from '../../../../base/common/actions.js';
import { dshAccountClientMetadata, DSH_RPC, IDshMainService } from '../../../../platform/dsh/common/dshProtocol.js';
import { DSH_DESKTOP_OPEN_URL } from '../../../../platform/dsh/common/dshProductGuards.js';
import { IDshAccountService, IDshAccountSnapshot } from '../common/dshAccount.js';
import { IDshConnectionService } from '../../dshConnection/common/dshConnection.js';
import { mainWindow } from '../../../../base/browser/window.js';

export class DshAccountService extends Disposable implements IDshAccountService {

	declare readonly _serviceBrand: undefined;

	private readonly _onDidChangeAccount = this._register(new Emitter<IDshAccountSnapshot | undefined>());
	readonly onDidChangeAccount = this._onDidChangeAccount.event;

	private _account: IDshAccountSnapshot | undefined;
	get account(): IDshAccountSnapshot | undefined { return this._account; }

	private _pendingSignInAttemptId: string | undefined;
	get pendingSignInAttemptId(): string | undefined { return this._pendingSignInAttemptId; }

	private _lastRefreshAt = 0;
	private readonly _focusRefreshThrottleMs = 60_000;

	constructor(
		@IDshMainService private readonly dshMainService: IDshMainService,
		@IOpenerService private readonly openerService: IOpenerService,
		@ILogService private readonly logService: ILogService,
		@INotificationService private readonly notificationService: INotificationService,
		@IDshConnectionService connectionService: IDshConnectionService,
	) {
		super();
		// Pull once when the Host link becomes live, then only on real triggers
		// (sign-in/out, window focus). Polling this RPC pair every few seconds
		// kept the renderer and main process awake for no user-visible gain.
		this._register(connectionService.onDidChangeState(state => {
			if (state.phase === 'live' && this._account === undefined) {
				void this.refresh();
			}
		}));
		this._register(addDisposableListener(mainWindow, 'focus', () => {
			const now = Date.now();
			if (now - this._lastRefreshAt >= this._focusRefreshThrottleMs) {
				void this.refresh();
			}
		}));
	}

	async refresh(): Promise<IDshAccountSnapshot> {
		this._lastRefreshAt = Date.now();
		try {
			const status = await this.dshMainService.status();
			if (!status.reachable) {
				return this.setAccount({ signedIn: false, unavailable: true, name: '', contact: '', avatarUrl: '' });
			}
			// Host `account/getState` takes an empty args object (no client metadata).
			const state = await this.dshMainService.request(DSH_RPC.accountGetState, {}) as { status?: string } | undefined;
			const stored = state?.status === 'credential-stored';
			let name = '';
			let contact = '';
			let avatarUrl = '';
			if (stored) {
				try {
					const profile = await this.dshMainService.request(DSH_RPC.accountGetProfile, {
						client: dshAccountClientMetadata(this.locale()),
					}) as { status?: string; value?: { name?: string | null; contact?: string | null; avatarUrl?: string | null } } | undefined;
					const p = profile?.status === 'ready' ? profile.value : undefined;
					if (p) {
						name = typeof p.name === 'string' ? p.name : '';
						contact = typeof p.contact === 'string' ? p.contact : '';
						avatarUrl = this.safeAvatar(typeof p.avatarUrl === 'string' ? p.avatarUrl : '');
					}
				} catch (profileError) {
					this.logService.warn('[dsh] accountGetProfile failed', profileError);
				}
			}
			return this.setAccount({ signedIn: stored, unavailable: false, name, contact, avatarUrl });
		} catch (error) {
			this.logService.error(error);
			return this.setAccount({ signedIn: false, unavailable: true, name: '', contact: '', avatarUrl: '' });
		}
	}

	async signIn(): Promise<void> {
		try {
			const res = await this.dshMainService.request(DSH_RPC.accountStartSignIn, {
				client: dshAccountClientMetadata(this.locale()),
				callbackOrigin: `${mainWindow.location.protocol}//${mainWindow.location.host}`,
				loginSource: 'desktop',
			}) as { attempt?: { authorizeUrl?: string; attemptId?: string } } | undefined;
			const authorizeUrl = res?.attempt?.authorizeUrl;
			const attemptId = res?.attempt?.attemptId;
			if (authorizeUrl) {
				await this.openerService.open(URI.parse(authorizeUrl));
			}
			if (typeof attemptId === 'string' && attemptId !== '') {
				this._pendingSignInAttemptId = attemptId;
				this.notificationService.notify({
					severity: Severity.Info,
					message: localize('dsh.signInPending', "Complete the DeepSeek authorization in your browser."),
					actions: {
						primary: [new Action('dsh.cancelSignIn', localize('dsh.cancelSignIn', "Cancel sign-in"), undefined, true, () => {
							void this.cancelSignIn(attemptId);
						})],
					},
				});
			}
			await this.refresh();
		} catch (error) {
			this.logService.error(error);
		}
	}

	async cancelSignIn(attemptId: string = this._pendingSignInAttemptId ?? ''): Promise<void> {
		if (!attemptId) {
			return;
		}
		try {
			await this.dshMainService.request(DSH_RPC.accountCancelSignIn, { attemptId });
			if (this._pendingSignInAttemptId === attemptId) {
				this._pendingSignInAttemptId = undefined;
			}
			await this.refresh();
		} catch (error) {
			this.notificationService.warn(localize('dsh.cancelSignInFailed', "Could not cancel sign-in: {0}", error instanceof Error ? error.message : String(error)));
		}
	}

	/**
	 * Open / focus the DeepSeek Harness **Desktop** app (product contract §0.4).
	 *
	 * This must never call dshMainService.launch(): that asks the Host to bring
	 * up its *IDE* window, which is a different product surface (G15 root cause).
	 * dsh://open is the Desktop app's registered OS protocol.
	 */
	async openDesktop(): Promise<void> {
		try {
			await this.openerService.open(DSH_DESKTOP_OPEN_URL, { openExternal: true, skipValidation: true });
		} catch (error) {
			this.logService.error('[dsh] failed to open DeepSeek Harness desktop', error);
		}
	}

	private setAccount(next: IDshAccountSnapshot): IDshAccountSnapshot {
		this._account = next;
		this._onDidChangeAccount.fire(next);
		return next;
	}

	private locale(): string {
		try {
			const nav = (globalThis as { navigator?: { language?: string } }).navigator;
			return nav?.language || 'zh-cn';
		} catch {
			return 'zh-cn';
		}
	}

	private safeAvatar(value: string): string {
		try {
			const url = new URL(value);
			if (url.protocol === 'https:' || url.protocol === 'http:') {
				return url.href;
			}
		} catch {
			return '';
		}
		return '';
	}
}
