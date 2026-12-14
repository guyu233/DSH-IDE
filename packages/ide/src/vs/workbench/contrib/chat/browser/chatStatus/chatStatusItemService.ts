/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../../base/common/event.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { createDecorator } from '../../../../../platform/instantiation/common/instantiation.js';

/** PEEL: Chat Status product chrome removed; thin service for proposed API main thread. */
export const IChatStatusItemService = createDecorator<IChatStatusItemService>('chatStatusItemService');

export interface IChatStatusItemService {
	readonly _serviceBrand: undefined;
	readonly onDidChange: Event<void>;
	setOrUpdateEntry(_entry: unknown): void;
	deleteEntry(_id: string): void;
	getEntries(): readonly unknown[];
}

class NullChatStatusItemService implements IChatStatusItemService {
	declare readonly _serviceBrand: undefined;
	readonly onDidChange = Event.None;
	setOrUpdateEntry(_entry: unknown): void { }
	deleteEntry(_id: string): void { }
	getEntries(): readonly unknown[] { return []; }
}

registerSingleton(IChatStatusItemService, NullChatStatusItemService, InstantiationType.Delayed);
