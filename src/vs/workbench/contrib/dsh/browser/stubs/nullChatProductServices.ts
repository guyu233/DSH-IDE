/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Event } from '../../../../../base/common/event.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { constObservable } from '../../../../../base/common/observable.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { IVoiceChatService, IVoiceChatSession, IVoiceChatSessionOptions } from '../../../chat/common/voiceChatService.js';
import { IQuickChatOpenOptions, IQuickChatService } from '../../../chat/browser/chat.js';
import { IChatPetService } from '../../../chat/browser/chatPetService.js';

/**
 * Stock Quick Chat / Pet / Voice product surfaces removed.
 * Remaining injectors get inert stubs — Conversation is DSH.
 */

class NullQuickChatService implements IQuickChatService {
	declare readonly _serviceBrand: undefined;
	readonly onDidClose = Event.None;
	readonly enabled = false;
	readonly focused = false;
	readonly sessionResource = undefined;
	toggle(_options?: IQuickChatOpenOptions): void { }
	focus(): void { }
	open(_options?: IQuickChatOpenOptions): void { }
	close(): void { }
	openInChatView(): void { }
}

class NullChatPetService implements IChatPetService {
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

class NullVoiceChatService extends Disposable implements IVoiceChatService {
	declare readonly _serviceBrand: undefined;
	async createVoiceChatSession(_token: CancellationToken, _options: IVoiceChatSessionOptions): Promise<IVoiceChatSession> {
		return { onDidChange: Event.None };
	}
}

registerSingleton(IQuickChatService, NullQuickChatService, InstantiationType.Eager);
registerSingleton(IChatPetService, NullChatPetService, InstantiationType.Delayed);
registerSingleton(IVoiceChatService, NullVoiceChatService, InstantiationType.Delayed);
