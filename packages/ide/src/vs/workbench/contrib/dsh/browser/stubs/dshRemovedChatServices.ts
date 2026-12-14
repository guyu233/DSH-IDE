/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-owned service tokens for the removed stock chat product surfaces.
 *
 * `contrib/chat` is removed by the S3 refactor (`docs/known-issues.md` AL-040,
 * plan R-22). The DSH layer kept importing three stock chat *type* modules only
 * to name the interfaces it stubs out, which kept a live import edge into a
 * package scheduled for deletion.
 *
 * The tokens are recreated here instead of imported. That is safe **because of
 * how `createDecorator` works** (`platform/instantiation/common/instantiation.ts`):
 * it keys on the service-id string via `_util.serviceIds`, so
 *
 *     createDecorator<X>('quickChatService')
 *
 * yields the *same* identifier object no matter which module calls it first.
 * The criteria below are therefore interchangeable with the upstream ones as DI
 * keys, and this module stays valid after `contrib/chat` is deleted.
 *
 * **The service-id strings must never change**: they are the identity of the DI
 * tokens. A different string means a different service, and every consumer that
 * still injects the stock token would get `undefined`.
 *
 * Upstream mirrors:
 *   - `contrib/chat/browser/chat.ts:203`      → IQuickChatService 'quickChatService'
 *   - `contrib/chat/browser/chatPetService.ts:25` → IChatPetService 'chatPetService'
 *   - `contrib/chat/common/voiceChatService.ts:18` → IVoiceChatService 'voiceChatService'
 */

import { Event } from '../../../../../base/common/event.js';
import { createDecorator } from '../../../../../platform/instantiation/common/instantiation.js';

/** Options accepted by the stock quick-chat entry points (no-op in DSH-IDE). */
export interface IDshQuickChatOpenOptions {
	readonly query: string;
	readonly isPartialQuery?: boolean;
}

/** Stock `IQuickChatService`, stubbed to inert behaviour in DSH-IDE. */
export interface IDshQuickChatService {
	readonly _serviceBrand: undefined;
	readonly onDidClose: Event<void>;
	readonly enabled: boolean;
	readonly focused: boolean;
	toggle(options?: IDshQuickChatOpenOptions): void;
	focus(): void;
	open(options?: IDshQuickChatOpenOptions): void;
	close(): void;
	openInChatView(): void;
}

/** Stock `IChatPetService`, stubbed to inert behaviour in DSH-IDE. */
export interface IDshChatPetService {
	readonly _serviceBrand: undefined;
	toggle(): boolean;
	setColor(): void;
	setOnTheRun(): void;
	setScale(): void;
	resetScale(): void;
	unlockAchievement(): boolean;
	markAchievementSeen(): boolean;
	setAccessory(): void;
	resetAchievements(): void;
	setHorizontalPosition(): void;
}

/** Stock `IVoiceChatService`, stubbed to inert behaviour in DSH-IDE. */
export interface IDshVoiceChatService {
	readonly _serviceBrand: undefined;
	createVoiceChatSession(token: unknown, options: unknown): Promise<{ onDidChange: Event<unknown> }>;
}

export const IDshQuickChatService = createDecorator<IDshQuickChatService>('quickChatService');
export const IDshChatPetService = createDecorator<IDshChatPetService>('chatPetService');
export const IDshVoiceChatService = createDecorator<IDshVoiceChatService>('voiceChatService');
