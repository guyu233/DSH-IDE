/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * conversation surface entry (WB-Q22). Loaded only when installed + enabled.
 * Reuses the existing DSH Conversation host modules; persisted view/container ids
 * are unchanged.
 *
 * Wave 3 lifecycle: returns a disposer that removes the actions and the
 * surface-owned IDE MIME DnD adapter (no capture-phase listener survives a
 * disabled/unloaded conversation surface).
 */

export async function activate(): Promise<() => void> {
	await import('../../../workbench/contrib/dsh/browser/hosts/dshViews.contribution.js');
	await import('../../../workbench/contrib/dsh/browser/layout/dshViewLayoutContribution.js');
	await import('../../../workbench/contrib/dsh/browser/chrome/dshStatusBar.contribution.js');
	// Wave 3 (M5): the IDE MIME DnD adapter is owned by this surface (the
	// Desktop catalog only installs its embedded copy when no Workbench exists).
	const dnd = await import('./browser/dshConversationDndContribution.js');
	const { registerAction2 } = await import('../../../platform/actions/common/actions.js');
	const { DshToggleChatAction, DshToggleSidebarAction } = await import('../../../workbench/contrib/dsh/browser/keybindings/dshToggleChat.js');
	const disposables = [registerAction2(DshToggleChatAction), registerAction2(DshToggleSidebarAction)];
	return () => {
		for (const disposable of disposables) {
			try { disposable.dispose(); } catch { /* already disposed */ }
		}
		dnd.disposeConversationDnd();
	};
}
