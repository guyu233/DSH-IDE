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
import { DSH_CHAT_VIEW_ID } from '../hosts/dshViewIds.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { getDshClientBridge } from '../../../../services/dshSurface/common/dshClientBridge.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DSH_AVAILABLE_RESERVE, DSH_SIDE_BY_SIDE_MIN_WIDTH } from '../../../../services/dshShell/common/dshSidebarLayout.js';
import { absolutePathLabel, readSelection } from '../capabilities/dshIdeContext.js';
import { attachFileReferenceIntoDsh, attachSelectionIntoDsh, resolveAttachServices } from '../commands/dshCompose.js';
import { revealDshProductChat } from '../hosts/dshChatHost.js';
import { asDshChatViewPane } from '../hosts/dshChatViewPane.js';

export const DSH_TOGGLE_CHAT_COMMAND_ID = 'dsh.toggleChat';
export const DSH_TOGGLE_SIDEBAR_COMMAND_ID = 'dsh.toggleSidebar';

/**
 * Sole product Conversation command (控制面契约 §1.0 DOOR).
 * Toggles AuxBar/`DshChatViewPane` and focuses the Host composer via
 * `__DSH_IDE__` — never stock ChatWidget input.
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
		const attachServices = resolveAttachServices(accessor);
		const layoutService = accessor.get(IWorkbenchLayoutService);
		const viewsService = accessor.get(IViewsService);
		const viewDescriptorService = accessor.get(IViewDescriptorService);
		const dshSurface = accessor.get(IDshSurfaceService);
		// ServicesAccessor is only valid synchronously: resolve everything this
		// command needs before the first await, then never touch `accessor` again.
		const workspaceContextService = accessor.get(IWorkspaceContextService);
		const codeEditorService = accessor.get(ICodeEditorService);

		const location = viewDescriptorService.getViewLocationById(DSH_CHAT_VIEW_ID);
		const visible = viewsService.isViewVisible(DSH_CHAT_VIEW_ID);
		if (visible) {
			// Already open + selection → attach Chip+Quote and focus (VS Code–like),
			// do not close. Empty selection still toggles shut.
			try {
				const facts = readSelection(workspaceContextService, codeEditorService);
				if (!facts.empty) {
					await revealDshProductChat(viewsService, dshSurface, true);
					await attachSelectionIntoDsh(attachServices, facts);
					getDshClientBridge()?.focus();
					return;
				}
			} catch {
				/* fall through to hide */
			}
			setPartVisible(layoutService, location, false);
			return;
		}

		setPartVisible(layoutService, location, true);
		await revealDshProductChat(viewsService, dshSurface, true);
		// Opening Conversation with a non-empty selection → Chip + Quote;
		// otherwise pin the active file as a Chip (VS Code–like editor coupling).
		try {
			const facts = readSelection(workspaceContextService, codeEditorService);
			if (!facts.empty) {
				await attachSelectionIntoDsh(attachServices, facts);
				return;
			}
		} catch {
			/* fall through to active-file chip */
		}
		try {
			const editor = codeEditorService.getActiveCodeEditor()
				?? codeEditorService.getFocusedCodeEditor();
			const model = editor?.getModel();
			if (model) {
				await attachFileReferenceIntoDsh(attachServices, {
					path: absolutePathLabel(workspaceContextService, model.uri),
					kind: 'file',
				});
				return;
			}
		} catch {
			/* no active editor */
		}
		getDshClientBridge()?.focus();
	}
}

/**
 * Toggle the in-pane DSH session sidebar (sessions / workspaces).
 * Widens the Auxiliary Bar once when both columns do not yet fit.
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
		const layoutService = accessor.get(IWorkbenchLayoutService);

		layoutService.setPartHidden(false, Parts.AUXILIARYBAR_PART);
		await viewsService.openView(DSH_CHAT_VIEW_ID, false);
		const pane = asDshChatViewPane(viewsService.getActiveViewWithId(DSH_CHAT_VIEW_ID))
			?? asDshChatViewPane(viewsService.getViewWithId(DSH_CHAT_VIEW_ID));
		if (!pane) {
			return;
		}

		if (pane.isSessionsSidebarVisible()) {
			pane.setSessionsSidebarVisible(false);
			return;
		}

		const width = layoutService.getSize(Parts.AUXILIARYBAR_PART).width;
		const available = Math.max(0, globalThis.innerWidth - DSH_AVAILABLE_RESERVE);
		const target = Math.min(DSH_SIDE_BY_SIDE_MIN_WIDTH, available);
		if (target > width) {
			layoutService.resizePart(Parts.AUXILIARYBAR_PART, target - width, 0);
		}
		pane.setSessionsSidebarVisible(true);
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
