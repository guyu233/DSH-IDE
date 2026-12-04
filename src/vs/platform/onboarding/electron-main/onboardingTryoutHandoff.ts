/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { DeferredPromise } from '../../../base/common/async.js';
import { CancellationToken, CancellationTokenSource } from '../../../base/common/cancellation.js';
import { Disposable } from '../../../base/common/lifecycle.js';
import { isUUID } from '../../../base/common/uuid.js';
import { localize } from '../../../nls.js';
import { IEnvironmentMainService } from '../../environment/electron-main/environmentMainService.js';
import { ICodeWindow } from '../../window/electron-main/window.js';
import { IWindowsMainService } from '../../windows/electron-main/windows.js';
import { DSH_AGENTS_WINDOW_DISABLED } from '../../dsh/common/dshProductGuards.js';
import { IOnboardingTryoutWindowRequest, isOnboardingTryoutSource, OnboardingTryoutWindowRequestResult } from '../common/onboardingTryoutHandoff.js';

interface IPendingOnboardingTryout {
	readonly sourceWindowId: number;
	readonly cancellation: CancellationTokenSource;
	readonly completion: DeferredPromise<OnboardingTryoutWindowRequestResult>;
	destinationWindow: ICodeWindow | undefined;
}

export class OnboardingTryoutHandoff extends Disposable {
	private readonly pendingRequests = new Map<string, IPendingOnboardingTryout>();

	constructor(
		@IWindowsMainService private readonly _windowsMainService: IWindowsMainService,
		@IEnvironmentMainService private readonly _environmentService: IEnvironmentMainService,
	) {
		super();
	}

	async open(_sourceWindowId: number, request: IOnboardingTryoutWindowRequest): Promise<OnboardingTryoutWindowRequestResult> {
		if (this._store.isDisposed || !request || typeof request.requestId !== 'string' || !isUUID(request.requestId) || typeof request.tryoutId !== 'string' || !isOnboardingTryoutSource(request.source)) {
			throw new Error(localize('onboardingTryout.invalidRequest', "The feature example request is invalid."));
		}
		// Policy lives in platform/dsh/common/dshProductGuards.ts
		if (DSH_AGENTS_WINDOW_DISABLED) {
			throw new Error(localize('onboardingTryout.agentsDisabled', "Feature examples that require the Agents window are disabled in DSH-IDE."));
		}
		throw new Error(localize('onboardingTryout.unavailable', "Feature example handoff is unavailable."));
	}

	async cancel(sourceWindowId: number, requestId: string): Promise<void> {
		const pending = this.pendingRequests.get(requestId);
		if (pending?.sourceWindowId === sourceWindowId) {
			this.cancelPendingRequest(requestId, pending, 'cancelled');
		}
	}

	async complete(destinationWindowId: number, requestId: string, result: OnboardingTryoutWindowRequestResult): Promise<void> {
		const pending = this.pendingRequests.get(requestId);
		if (pending?.destinationWindow?.id === destinationWindowId && isRequestResult(result)) {
			await pending.completion.complete(result);
		}
	}

	private cancelPendingRequest(requestId: string, pending: IPendingOnboardingTryout, result: 'cancelled' | 'superseded'): void {
		pending.cancellation.cancel();
		pending.destinationWindow?.sendWhenReady('vscode:cancelOnboardingTryout', CancellationToken.None, requestId);
		void pending.completion.complete(result);
	}

	override dispose(): void {
		for (const [id, pending] of this.pendingRequests) {
			this.cancelPendingRequest(id, pending, 'cancelled');
			pending.cancellation.dispose();
		}
		this.pendingRequests.clear();
		super.dispose();
	}
}

function isRequestResult(value: unknown): value is OnboardingTryoutWindowRequestResult {
	return value === 'accepted' || value === 'cancelled' || value === 'rejected' || value === 'superseded';
}
