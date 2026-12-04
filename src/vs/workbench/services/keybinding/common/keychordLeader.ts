/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createSimpleKeybinding, Keybinding, KeyCodeChord } from '../../../../base/common/keybindings.js';
import { KeyCode, KeyMod } from '../../../../base/common/keyCodes.js';
import { OperatingSystem } from '../../../../base/common/platform.js';
import { IKeybindingItem } from '../../../../platform/keybinding/common/keybindingsRegistry.js';

/**
 * Cursor-style chord-leader command. Its current keybinding is the first key of
 * every default multi-chord that used to start with Ctrl/Cmd+K. Host DSH
 * shortcuts are unrelated — this only rewrites the workbench keybinding table.
 */
export const KEYCHORD_LEADER_COMMAND_ID = 'workbench.action.keychord.leader';

export interface IKeychordLeaderUserBinding {
	readonly command: string | null;
	readonly keybinding: Keybinding | null;
}

/** VS Code's historical chord prefix: Ctrl+K (Win/Linux) / Cmd+K (Mac). */
export function createLegacyVsCodeKeychordLeaderChord(os: OperatingSystem): KeyCodeChord {
	return createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyK, os);
}

/**
 * DSH-IDE default after reclaiming Ctrl/Cmd+K for Chat (Cursor convention):
 * Ctrl/Cmd+R on every OS (matches current Cursor Keyboard Shortcuts docs).
 */
export function createDefaultKeychordLeaderChord(os: OperatingSystem): KeyCodeChord {
	return createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyR, os);
}

/**
 * Prefer the user's latest positive binding for {@link KEYCHORD_LEADER_COMMAND_ID};
 * otherwise the product default. Removals alone do not clear the rewrite target —
 * Ctrl/Cmd+K must stay free for Chat.
 */
export function resolveKeychordLeaderChord(
	userItems: readonly IKeychordLeaderUserBinding[],
	os: OperatingSystem,
): KeyCodeChord {
	for (let i = userItems.length - 1; i >= 0; i--) {
		const item = userItems[i];
		if (item.command !== KEYCHORD_LEADER_COMMAND_ID || !item.keybinding) {
			continue;
		}
		const first = item.keybinding.chords[0];
		if (item.keybinding.chords.length === 1 && first instanceof KeyCodeChord) {
			return first;
		}
	}
	return createDefaultKeychordLeaderChord(os);
}

export function rewriteKeybindingChordLeader(
	keybinding: Keybinding,
	legacyLeader: KeyCodeChord,
	newLeader: KeyCodeChord,
): Keybinding {
	if (keybinding.chords.length < 2 || legacyLeader.equals(newLeader)) {
		return keybinding;
	}
	const first = keybinding.chords[0];
	if (!(first instanceof KeyCodeChord) || !first.equals(legacyLeader)) {
		return keybinding;
	}
	return new Keybinding([newLeader, ...keybinding.chords.slice(1)]);
}

/**
 * Rewrite default (and extension-default) multi-chords that still start with
 * Ctrl/Cmd+K so the product can bind that key to Chat. Does not mutate `items`.
 */
export function applyKeychordLeaderToDefaultKeybindings(
	items: readonly IKeybindingItem[],
	leader: KeyCodeChord,
	os: OperatingSystem,
): IKeybindingItem[] {
	const legacyLeader = createLegacyVsCodeKeychordLeaderChord(os);
	if (legacyLeader.equals(leader)) {
		return items.slice();
	}

	let changed = false;
	const result: IKeybindingItem[] = [];
	for (const item of items) {
		if (!item.keybinding) {
			result.push(item);
			continue;
		}
		const rewritten = rewriteKeybindingChordLeader(item.keybinding, legacyLeader, leader);
		if (rewritten === item.keybinding) {
			result.push(item);
			continue;
		}
		changed = true;
		result.push({ ...item, keybinding: rewritten });
	}
	return changed ? result : items.slice();
}
