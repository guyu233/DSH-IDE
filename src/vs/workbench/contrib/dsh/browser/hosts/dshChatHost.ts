/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ChatViewId } from '../../../chat/browser/chat.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';

/**
 * Product chat lives in `DshChatViewPane` (no VS Code `IChatWidget`).
 * Callers that used to open `ChatViewId` and call `.widget` / `loadSession`
 * must use this instead ...sessions stay inside the official DSH client.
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
