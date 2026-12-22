/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { createSimpleKeybinding, Keybinding, KeyCodeChord } from '../../../../../base/common/keybindings.js';
import { KeyCode, KeyMod } from '../../../../../base/common/keyCodes.js';
import { OperatingSystem } from '../../../../../base/common/platform.js';
import { IKeybindingItem } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';
import {
	applyKeychordLeaderToDefaultKeybindings,
	createDefaultKeychordLeaderChord,
	createLegacyVsCodeKeychordLeaderChord,
	KEYCHORD_LEADER_COMMAND_ID,
	resolveKeychordLeaderChord,
	rewriteKeybindingChordLeader,
} from '../../common/dshKeychordLeader.js';

suite('DSH-IDE keychord leader', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('defaults follow Cursor Ctrl/Cmd+R leader', () => {
		assert.ok(createDefaultKeychordLeaderChord(OperatingSystem.Windows).equals(
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyR, OperatingSystem.Windows)));
		assert.ok(createDefaultKeychordLeaderChord(OperatingSystem.Linux).equals(
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyR, OperatingSystem.Linux)));
		assert.ok(createDefaultKeychordLeaderChord(OperatingSystem.Macintosh).equals(
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyR, OperatingSystem.Macintosh)));
	});

	test('resolveKeychordLeaderChord prefers last user binding', () => {
		const os = OperatingSystem.Windows;
		const userCtrlK = new Keybinding([createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyK, os)]);
		const userCtrlR = new Keybinding([createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyR, os)]);
		const chord = resolveKeychordLeaderChord([
			{ command: KEYCHORD_LEADER_COMMAND_ID, keybinding: userCtrlK },
			{ command: KEYCHORD_LEADER_COMMAND_ID, keybinding: userCtrlR },
		], os);
		assert.ok(chord.equals(createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyR, os)));
	});

	test('rewrite replaces only legacy Ctrl/Cmd+K multi-chords', () => {
		const os = OperatingSystem.Windows;
		const legacy = createLegacyVsCodeKeychordLeaderChord(os);
		const leader = createDefaultKeychordLeaderChord(os);
		const openShortcuts = new Keybinding([
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyK, os),
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyS, os),
		]);
		const rewritten = rewriteKeybindingChordLeader(openShortcuts, legacy, leader);
		assert.ok(rewritten.chords[0].equals(leader));
		assert.ok((rewritten.chords[1] as KeyCodeChord).equals(
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyS, os)));

		const single = new Keybinding([createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyK, os)]);
		assert.strictEqual(rewriteKeybindingChordLeader(single, legacy, leader), single);

		const other = new Keybinding([
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyU, os),
			createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyS, os),
		]);
		assert.strictEqual(rewriteKeybindingChordLeader(other, legacy, leader), other);
	});

	test('applyKeychordLeaderToDefaultKeybindings rewrites matching defaults', () => {
		const os = OperatingSystem.Windows;
		const leader = createDefaultKeychordLeaderChord(os);
		const items: IKeybindingItem[] = [{
			keybinding: new Keybinding([
				createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyK, os),
				createSimpleKeybinding(KeyMod.CtrlCmd | KeyCode.KeyS, os),
			]),
			command: 'workbench.action.openGlobalKeybindings',
			when: undefined,
			weight1: 0,
			weight2: 0,
			extensionId: null,
			isBuiltinExtension: false,
		}];
		const rewritten = applyKeychordLeaderToDefaultKeybindings(items, leader, os);
		assert.notStrictEqual(rewritten[0], items[0]);
		assert.ok(rewritten[0].keybinding!.chords[0].equals(leader));
		// original untouched
		assert.ok(items[0].keybinding!.chords[0].equals(createLegacyVsCodeKeychordLeaderChord(os)));
	});
});
