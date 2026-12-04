/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize2 } from '../../../../../nls.js';
import { Action2 } from '../../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IViewDescriptorService, ViewContainerLocation } from '../../../../common/views.js';
import { IWorkbenchLayoutService, Parts } from '../../../../services/layout/browser/layoutService.js';
import { ChatViewContainerId, ChatViewId } from '../../../chat/browser/chat.js';
import { getDshClientBridge } from '../../../../services/dshSurface/common/dshClientBridge.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { revealDshProductChat } from '../hosts/dshChatHost.js';
import { DshSidebarViewId } from '../hosts/dshViews.js';

export const DSH_TOGGLE_CHAT_COMMAND_ID = 'dsh.toggleChat';
export const DSH_TOGGLE_SIDEBAR_COMMAND_ID = 'dsh.toggleSidebar';

/**
 * Toggle the DSH chat surface (aux bar / panel hosting DshChatViewPane) and
 * focus the Host composer via `__DSH_IDE__` — not VS Code's ChatWidget input.
 */
export class DshToggleChatAction extends Action2 {
	constructor() {
		super({
			id: DSH_TOGGLE_CHAT_COMMAND_ID,
			title: localize2('dsh.toggleChat', 'Toggle Conversation'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	override async run(accessor: ServicesAccessor): Promise<void> {
		const layoutService = accessor.get(IWorkbenchLayoutService);
		const viewsService = accessor.get(IViewsService);
		const viewDescriptorService = accessor.get(IViewDescriptorService);
		const dshSurface = accessor.get(IDshSurfaceService);

		const location = viewDescriptorService.getViewLocationById(ChatViewId);
		const visible = viewsService.isViewVisible(ChatViewId);
		if (visible) {
			setPartVisible(layoutService, location, false);
			return;
		}

		setPartVisible(layoutService, location, true);
		await revealDshProductChat(viewsService, dshSurface, true);
		getDshClientBridge()?.focus();
	}
}

/**
 * Toggle the DSH sidebar (sessions / workspaces). It lives in the same
 * Auxiliary Bar container; the layout contribution widens that part when the
 * user opens it below the side-by-side breakpoint.
 */
export class DshToggleSidebarAction extends Action2 {
	constructor() {
		super({
			id: DSH_TOGGLE_SIDEBAR_COMMAND_ID,
			title: localize2('dsh.toggleSidebar', 'Toggle Sidebar'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	override async run(accessor: ServicesAccessor): Promise<void> {
		const viewsService = accessor.get(IViewsService);
		const viewDescriptorService = accessor.get(IViewDescriptorService);
		const container = viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (!container) {
			return;
		}
		const model = viewDescriptorService.getViewContainerModel(container);
		const visible = model.isVisible(DshSidebarViewId);
		if (visible) {
			model.setVisible(DshSidebarViewId, false);
			return;
		}
		model.setVisible(DshSidebarViewId, true);
		await viewsService.openView(DshSidebarViewId, true);
	}
}

function setPartVisible(
	layoutService: IWorkbenchLayoutService,
	location: ViewContainerLocation | null,
	visible: boolean,
): void {
	let part: Parts.PANEL_PART | Parts.SIDEBAR_PART | Parts.AUXILIARYBAR_PART | undefined;
	switch (location) {
		case ViewContainerLocation.Panel:
			part = Parts.PANEL_PART;
			break;
		case ViewContainerLocation.Sidebar:
			part = Parts.SIDEBAR_PART;
			break;
		case ViewContainerLocation.AuxiliaryBar:
			part = Parts.AUXILIARYBAR_PART;
			break;
	}
	if (part) {
		layoutService.setPartHidden(!visible, part);
	}
}
