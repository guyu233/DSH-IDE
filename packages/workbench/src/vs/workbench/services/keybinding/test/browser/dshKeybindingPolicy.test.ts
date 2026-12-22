/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { OperatingSystem } from '../../../../../base/common/platform.js';
import { getDshKeyRemaps, getDshKeyRemovals } from '../../common/dshKeybindingCatalog.js';
import { createDshProductKeybindingOverrides, migrateLegacyCtrlKChordKey } from '../../common/dshKeybindingPolicy.js';

suite('DSH-IDE keybinding policy', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('Win removals free product keys including voice Ctrl+I', () => {
		const commands = createDshProductKeybindingOverrides(OperatingSystem.Windows).map(o => o.command);
		assert.ok(commands.includes('-workbench.action.openRecent'));
		assert.ok(commands.includes('-workbench.action.reloadWindow'));
		assert.ok(commands.includes('-workbench.action.chat.startVoiceChat'));
		assert.ok(commands.includes('-workbench.action.chat.toggleSpeechToText'));
		assert.ok(commands.includes('-inlineChat.start'));
		assert.ok(!commands.includes('-workbench.action.terminal.clear'));
		assert.ok(commands.includes('-workbench.action.toggleSidebarVisibility'), 'Ctrl/Cmd+B is released from the stock primary sidebar');
	});

	test('Open Recent and Reload remaps use distinct keys', () => {
		const remaps = getDshKeyRemaps(OperatingSystem.Windows);
		const recent = remaps.find(r => r.command === 'workbench.action.openRecent');
		const reload = remaps.find(r => r.command === 'workbench.action.reloadWindow');
		assert.ok(recent);
		assert.ok(reload);
		assert.notStrictEqual(recent!.primary, reload!.primary);
	});

	test('Stock voice commands are not remapped onto dead ids', () => {
		const remaps = getDshKeyRemaps(OperatingSystem.Linux);
		assert.ok(!remaps.some(r => r.command === 'workbench.action.chat.startVoiceChat'));
		assert.ok(!remaps.some(r => r.command === 'workbench.action.chat.toggleSpeechToText'));
		assert.ok(!remaps.some(r => r.command === 'workbench.action.chat.holdToVoiceChatInChatView'));
	});

	test('Mac removals include terminal/REPL clear', () => {
		const removals = getDshKeyRemovals(OperatingSystem.Macintosh).map(r => r.command);
		assert.ok(removals.includes('workbench.action.terminal.clear'));
		assert.ok(removals.includes('workbench.debug.panel.action.clearReplAction'));
		assert.ok(!removals.includes('workbench.action.openRecent'));
	});

	test('migrateLegacyCtrlKChordKey rewrites multi-chords only', () => {
		assert.strictEqual(migrateLegacyCtrlKChordKey('ctrl+k ctrl+s'), 'ctrl+r ctrl+s');
		assert.strictEqual(migrateLegacyCtrlKChordKey('cmd+k cmd+s'), 'cmd+r cmd+s');
		assert.strictEqual(migrateLegacyCtrlKChordKey('ctrl+m ctrl+s'), 'ctrl+r ctrl+s');
		assert.strictEqual(migrateLegacyCtrlKChordKey('ctrl+k'), undefined);
		assert.strictEqual(migrateLegacyCtrlKChordKey('ctrl+l'), undefined);
	});
});
