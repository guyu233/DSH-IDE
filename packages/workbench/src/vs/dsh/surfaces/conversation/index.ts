/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * conversation surface entry (WB-Q22). Loaded only when installed + enabled.
 * Reuses the existing DSH Conversation host modules; persisted view/container ids
 * are unchanged.
 */

export async function activate(): Promise<void> {
	await import('../../../workbench/contrib/dsh/browser/hosts/dshViews.contribution.js');
	await import('../../../workbench/contrib/dsh/browser/layout/dshViewLayoutContribution.js');
	await import('../../../workbench/contrib/dsh/browser/chrome/dshStatusBar.contribution.js');
	const { registerAction2 } = await import('../../../platform/actions/common/actions.js');
	const { DshToggleChatAction, DshToggleSidebarAction } = await import('../../../workbench/contrib/dsh/browser/keybindings/dshToggleChat.js');
	registerAction2(DshToggleChatAction);
	registerAction2(DshToggleSidebarAction);
}
