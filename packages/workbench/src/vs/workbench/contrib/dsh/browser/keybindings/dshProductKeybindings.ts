/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { KeyCode, KeyMod } from '../../../../../base/common/keyCodes.js';
import { OS } from '../../../../../base/common/platform.js';
import { localize, localize2 } from '../../../../../nls.js';
import { Categories } from '../../../../../platform/action/common/actionCommonCategories.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { KeybindingWeight, KeybindingsRegistry } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { EditorContextKeys } from '../../../../../editor/common/editorContextKeys.js';
import { getDshKeyRemaps } from '../../../../services/keybinding/common/dshKeybindingCatalog.js';
import { KEYCHORD_LEADER_COMMAND_ID } from '../../../../services/keybinding/common/dshKeychordLeader.js';
import { DSH_OPEN_SETTINGS_COMMAND_ID } from '../hosts/dshSettingsIds.js';
import { DSH_TOGGLE_CHAT_COMMAND_ID, DSH_TOGGLE_SIDEBAR_COMMAND_ID } from './dshToggleChat.js';

/**
 * DSH-IDE product keyboard layer (sole key owner).
 * Remaps come from {@link getDshKeyRemaps}; Host shortcuts only receive invoke.
 */

// Wave 1 (WB-Q22): DshToggleChatAction / DshToggleSidebarAction are registered
// by the conversation surface entry so a disabled/uninstalled surface never
// gets a live executable entry. The keybinding rules below stay global.

registerAction2(class KeychordLeaderAction extends Action2 {
	constructor() {
		super({
			id: KEYCHORD_LEADER_COMMAND_ID,
			title: localize2('keychordLeader', 'Keychord Leader'),
			category: Categories.Preferences,
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib,
				when: ContextKeyExpr.false(),
				primary: KeyMod.CtrlCmd | KeyCode.KeyR,
			},
		});
	}

	override run(accessor: ServicesAccessor): void {
		accessor.get(INotificationService).info(localize(
			'keychordLeader.help',
			"Change '{0}' in Keyboard Shortcuts to move every former Ctrl/Cmd+K chord. Default is Ctrl/Cmd+R (Keyboard Shortcuts: Ctrl/Cmd+R Ctrl/Cmd+S). Ctrl/Cmd+K/L/I toggle DSH Chat; Voice is Ctrl/Cmd+Shift+Space.",
			KEYCHORD_LEADER_COMMAND_ID,
		));
	}
});

// Toggle Chat — Cursor sidepanel keys
KeybindingsRegistry.registerKeybindingRule({
	id: DSH_TOGGLE_CHAT_COMMAND_ID,
	weight: KeybindingWeight.WorkbenchContrib + 10,
	primary: KeyMod.CtrlCmd | KeyCode.KeyK,
	secondary: [
		KeyMod.CtrlCmd | KeyCode.KeyL,
		KeyMod.CtrlCmd | KeyCode.KeyI,
	],
});

// Toggle DSH sidebar — Ctrl/Cmd+B. The stock primary-sidebar toggle
// (workbench.action.toggleSidebarVisibility, stock Explorer) releases Ctrl/Cmd+B
// through getDshKeyRemovals, so one chord has one meaning: the DSH main sidebar
// (same as ExpandButton's tooltip, which reads the DSH shortcut catalog).
// Ctrl/Cmd+Alt+J stays as the secondary product chord.
KeybindingsRegistry.registerKeybindingRule({
	id: DSH_TOGGLE_SIDEBAR_COMMAND_ID,
	weight: KeybindingWeight.WorkbenchContrib + 10,
	primary: KeyMod.CtrlCmd | KeyCode.KeyB,
	secondary: [KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyJ],
});

// Add selection to Chat — Cursor Ctrl/Cmd+Shift+L
KeybindingsRegistry.registerKeybindingRule({
	id: 'dsh.sendSelection',
	weight: KeybindingWeight.WorkbenchContrib + 10,
	when: ContextKeyExpr.and(EditorContextKeys.textInputFocus, EditorContextKeys.hasNonEmptySelection),
	primary: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyL,
});

// DSH Settings — Cursor Ctrl/Cmd+Shift+J
KeybindingsRegistry.registerKeybindingRule({
	id: DSH_OPEN_SETTINGS_COMMAND_ID,
	weight: KeybindingWeight.WorkbenchContrib,
	primary: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyJ,
});

for (const remap of getDshKeyRemaps(OS)) {
	KeybindingsRegistry.registerKeybindingRule({
		id: remap.command,
		weight: remap.weight,
		when: remap.when ? ContextKeyExpr.deserialize(remap.when) : undefined,
		primary: remap.primary,
		secondary: remap.secondary,
		mac: remap.macPrimary !== undefined ? { primary: remap.macPrimary } : undefined,
	});
}
