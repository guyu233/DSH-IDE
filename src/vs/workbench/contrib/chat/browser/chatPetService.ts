/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../base/common/event.js';
import { IObservable } from '../../../../base/common/observable.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';

/** PEEL: pet product UI removed; types kept for Null DI + leftover unlock call sites. */
export type ChatPetColor = string;
export type ChatPetVariant = 'stable' | 'insiders';
export type ChatPetAchievementId = string;
export type ChatPetAccessoryId = string;

export const ChatPetAchievementIds = {
	ChatReferenceOpened: 'chatReferenceOpened',
	ModelSwitch: 'modelSwitch',
	QueueOrSteeringMessage: 'queueOrSteeringMessage',
	FirstChatMessage: 'firstChatMessage',
	RequestRevision: 'requestRevision',
	ImageRequest: 'imageRequest',
} as const;

export const IChatPetService = createDecorator<IChatPetService>('chatPetService');

export interface IChatPetService {
	readonly _serviceBrand: undefined;
	readonly enabled: IObservable<boolean>;
	readonly color: IObservable<ChatPetColor>;
	readonly onTheRun: IObservable<boolean>;
	readonly scale: IObservable<number>;
	readonly unlockedAchievements: IObservable<readonly ChatPetAchievementId[]>;
	readonly unseenAchievements: IObservable<readonly ChatPetAchievementId[]>;
	readonly selectedAccessory: IObservable<ChatPetAccessoryId | undefined>;
	readonly onDidUnlockAchievement: Event<ChatPetAchievementId>;
	readonly horizontalPosition: IObservable<number | undefined>;
	toggle(): boolean;
	setColor(color: ChatPetColor): void;
	setOnTheRun(onTheRun: boolean): void;
	setScale(scale: number): void;
	resetScale(): void;
	unlockAchievement(id: ChatPetAchievementId): boolean;
	markAchievementSeen(id: ChatPetAchievementId): boolean;
	setAccessory(id: ChatPetAccessoryId | undefined): void;
	resetAchievements(): void;
	setHorizontalPosition(position: number): void;
}
