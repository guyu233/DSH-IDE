/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IViewsService } from '../../../services/views/common/viewsService.js';
import { IChatWidget, IChatWidgetService } from '../../chat/browser/chat.js';
import { revealDshProductChat } from '../../dsh/browser/hosts/dshChatHost.js';

/**
 * Product chat is DSH (no VS Code IChatWidget). Reveal the DSH surface and
 * return undefined so callers skip widget-only follow-ups.
 */
export async function openPanelChatAndGetWidget(viewsService: IViewsService, _chatService: IChatWidgetService): Promise<IChatWidget | undefined> {
	await revealDshProductChat(viewsService, undefined, true);
	return undefined;
}
