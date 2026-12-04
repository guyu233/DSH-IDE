/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../base/common/event.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';

export const IDshAccountService = createDecorator<IDshAccountService>('dshAccountService');

export interface IDshAccountSnapshot {
	readonly signedIn: boolean;
	readonly unavailable: boolean;
	readonly name: string;
	readonly contact: string;
	readonly avatarUrl: string;
}

/**
 * Window-level DeepSeek account projection (Host account RPCs via IDshMainService).
 *
 * Lives in workbench/services so Activity Bar chrome can consume it without
 * pulling contrib into browser parts.
 */
export interface IDshAccountService {
	readonly _serviceBrand: undefined;

	readonly onDidChangeAccount: Event<IDshAccountSnapshot | undefined>;
	readonly account: IDshAccountSnapshot | undefined;
	readonly pendingSignInAttemptId: string | undefined;

	refresh(): Promise<IDshAccountSnapshot>;
	signIn(): Promise<void>;
	cancelSignIn(attemptId?: string): Promise<void>;
	openDesktop(): Promise<void>;
}
