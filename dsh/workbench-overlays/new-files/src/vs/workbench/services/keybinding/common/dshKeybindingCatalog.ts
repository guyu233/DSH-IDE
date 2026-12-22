/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { KeyChord, KeyCode, KeyMod } from '../../../../base/common/keyCodes.js';
import { OperatingSystem } from '../../../../base/common/platform.js';
import { KeybindingWeight } from '../../../../platform/keybinding/common/keybindingsRegistry.js';

/**
 * Single source of truth for DSH-IDE keyboard policy (Cursor-style).
 *
 * - Product keys: what DSH-IDE owns
 * - Removals: upstream defaults cleared so those keys are free
 * - Remaps: explicit new homes so nothing feels "stolen without replacement"
 *
 * Host `@deepseek-ai/dsh-client-shortcuts` is NOT listed here — its keyboard
 * dispatch is fenced separately; only VS Code bindings live in this catalog.
 */

export interface IDshKeyRemoval {
	readonly command: string;
	readonly key: number;
	/** When set, only apply on that OS. */
	readonly os?: OperatingSystem;
}

export interface IDshKeyRemap {
	readonly command: string;
	readonly primary: number;
	readonly weight: number;
	readonly when?: string;
	readonly macPrimary?: number;
	readonly secondary?: number[];
	readonly os?: OperatingSystem;
}

/** Commands whose Ctrl/Cmd+I defaults must yield to Toggle Chat / Voice remap. */
const CTRL_I_REMOVALS: readonly string[] = [
	'inlineChat.start',
	'inlineChat.askInChat',
	'notebook.cell.chat.start',
	'editor.action.triggerSuggest',
	'workbench.action.chat.holdToVoiceChatInChatView',
	'workbench.action.chat.startVoiceChat',
	'workbench.action.chat.toggleSpeechToText',
];

const CTRL_L_REMOVALS: readonly string[] = [
	'expandLineSelection',
	'workbench.action.chat.newChat',
];

const CTRL_R_REMOVALS_ALL: readonly string[] = [
	'workbench.action.reloadWindow',
];

export function getDshKeyRemovals(os: OperatingSystem): readonly IDshKeyRemoval[] {
	const out: IDshKeyRemoval[] = [];

	if (os !== OperatingSystem.Macintosh) {
		out.push({ command: 'workbench.action.openRecent', key: KeyMod.CtrlCmd | KeyCode.KeyR });
	}
	for (const command of CTRL_R_REMOVALS_ALL) {
		out.push({ command, key: KeyMod.CtrlCmd | KeyCode.KeyR });
	}
	for (const command of CTRL_L_REMOVALS) {
		out.push({ command, key: KeyMod.CtrlCmd | KeyCode.KeyL });
	}
	for (const command of CTRL_I_REMOVALS) {
		out.push({ command, key: KeyMod.CtrlCmd | KeyCode.KeyI });
	}
	out.push({ command: 'editor.action.selectHighlights', key: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyL });
	// 2026-12-22: Ctrl/Cmd+B belongs to the DSH main sidebar (dsh.toggleSidebar), not to stock
	// Explorer. The stock Primary Side Bar still collapses from its own UI / the View menu.
	out.push({ command: 'workbench.action.toggleSidebarVisibility', key: KeyMod.CtrlCmd | KeyCode.KeyB });

	if (os === OperatingSystem.Macintosh) {
		out.push({ command: 'workbench.action.terminal.clear', key: KeyMod.CtrlCmd | KeyCode.KeyK, os: OperatingSystem.Macintosh });
		out.push({ command: 'workbench.debug.panel.action.clearReplAction', key: KeyMod.CtrlCmd | KeyCode.KeyK, os: OperatingSystem.Macintosh });
	}

	return out;
}

/**
 * Replacement homes for removed defaults — every stolen key gets an explicit new binding.
 */
export function getDshKeyRemaps(os: OperatingSystem): readonly IDshKeyRemap[] {
	const remaps: IDshKeyRemap[] = [
		// Dev reload — distinct from Open Recent (Ctrl+Alt+R)
		{
			command: 'workbench.action.reloadWindow',
			primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyMod.Shift | KeyCode.KeyR,
			weight: KeybindingWeight.WorkbenchContrib + 50,
			when: 'isDevelopment',
		},
		{
			command: 'expandLineSelection',
			primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyL,
			weight: KeybindingWeight.EditorCore,
			when: 'textInputFocus',
		},
		{
			command: 'editor.action.selectHighlights',
			primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyMod.Shift | KeyCode.KeyL,
			weight: KeybindingWeight.EditorContrib,
			when: 'editorFocus',
		},
		// Stock voice/speech commands removed — do not remap Ctrl/Cmd+Shift+Space onto dead ids.
		{
			command: 'workbench.action.browser.reload',
			primary: KeyCode.F5,
			secondary: [KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyR],
			weight: KeybindingWeight.WorkbenchContrib + 75,
			when: 'browserFocused',
		},
		{
			command: 'workbench.action.browser.focusUrlInput',
			primary: KeyMod.CtrlCmd | KeyCode.KeyL,
			weight: KeybindingWeight.WorkbenchContrib + 75,
			when: 'browserFocused',
		},
	];

	if (os !== OperatingSystem.Macintosh) {
		remaps.push({
			command: 'workbench.action.openRecent',
			primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyR,
			weight: KeybindingWeight.WorkbenchContrib,
		});
	}

	if (os === OperatingSystem.Macintosh) {
		const clearChord = KeyChord(KeyMod.CtrlCmd | KeyCode.KeyR, KeyMod.CtrlCmd | KeyCode.KeyK);
		remaps.push(
			{
				command: 'workbench.action.terminal.clear',
				primary: 0,
				macPrimary: clearChord,
				weight: KeybindingWeight.WorkbenchContrib + 1,
				os: OperatingSystem.Macintosh,
			},
			{
				command: 'workbench.debug.panel.action.clearReplAction',
				primary: 0,
				macPrimary: clearChord,
				weight: KeybindingWeight.WorkbenchContrib + 1,
				os: OperatingSystem.Macintosh,
			},
		);
	}

	return remaps.filter(remap => remap.os === undefined || remap.os === os);
}
