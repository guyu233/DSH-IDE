/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ChatViewId } from '../../../chat/browser/chat.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';

/**
 * Product Conversation door (控制面契约 §1.0 DOOR).
 *
 * Opens the `ChatViewId` slot, which is registered as `DshChatViewPane`
 * (CanvasHost) — not a stock `IChatWidget` ChatViewPane. Callers must not
 * read `.widget` / `loadSession` off this view.
 *
 * Allowed call sites: `dsh.toggleChat`, and `IChatWidgetService` reveal/openSession
 * when internal code needs the product surface visible. No stock chat.open bridges.
 */
export async function revealDshProductChat(
	viewsService: IViewsService,
	dshSurface: IDshSurfaceService | undefined,
	focus = true,
): Promise<void> {
	await viewsService.openView(ChatViewId, focus);
	if (dshSurface !== undefined) {
		await dshSurface.ensureBooted();
	}
}
