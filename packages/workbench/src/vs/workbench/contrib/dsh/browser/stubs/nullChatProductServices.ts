/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Event } from '../../../../../base/common/event.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { constObservable } from '../../../../../base/common/observable.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import {
	IDshChatPetService,
	IDshQuickChatOpenOptions,
	IDshQuickChatService,
	IDshVoiceChatService,
} from './dshRemovedChatServices.js';

/**
 * Stock Quick Chat / Pet / Voice product surfaces removed.
 * Remaining injectors get inert stubs — Conversation is DSH.
 */

class NullQuickChatService implements IDshQuickChatService {
	declare readonly _serviceBrand: undefined;
	readonly onDidClose = Event.None;
	readonly enabled = false;
	readonly focused = false;
	readonly sessionResource = undefined;
	toggle(_options?: IDshQuickChatOpenOptions): void { }
	focus(): void { }
	open(_options?: IDshQuickChatOpenOptions): void { }
	close(): void { }
	openInChatView(): void { }
}

class NullChatPetService implements IDshChatPetService {
	declare readonly _serviceBrand: undefined;
	readonly enabled = constObservable(false);
	readonly color = constObservable('stable');
	readonly onTheRun = constObservable(false);
	readonly scale = constObservable(1);
	readonly unlockedAchievements = constObservable([]);
	readonly unseenAchievements = constObservable([]);
	readonly selectedAccessory = constObservable(undefined);
	readonly onDidUnlockAchievement = Event.None;
	readonly horizontalPosition = constObservable(undefined);
	toggle(): boolean { return false; }
	setColor(): void { }
	setOnTheRun(): void { }
	setScale(): void { }
	resetScale(): void { }
	unlockAchievement(): boolean { return false; }
	markAchievementSeen(): boolean { return false; }
	setAccessory(): void { }
	resetAchievements(): void { }
	setHorizontalPosition(): void { }
}

class NullVoiceChatService extends Disposable implements IDshVoiceChatService {
	declare readonly _serviceBrand: undefined;
	async createVoiceChatSession(_token: CancellationToken, _options: unknown): Promise<{ onDidChange: Event<unknown> }> {
		return { onDidChange: Event.None };
	}
}

registerSingleton(IDshQuickChatService, NullQuickChatService, InstantiationType.Eager);
registerSingleton(IDshChatPetService, NullChatPetService, InstantiationType.Delayed);
registerSingleton(IDshVoiceChatService, NullVoiceChatService, InstantiationType.Delayed);
