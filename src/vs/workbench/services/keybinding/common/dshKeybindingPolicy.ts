/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { decodeKeybinding, Keybinding } from '../../../../base/common/keybindings.js';
import { OperatingSystem } from '../../../../base/common/platform.js';
import { getDshKeyRemovals } from './dshKeybindingCatalog.js';
import { IUserKeybindingItem } from './keybindingIO.js';

/**
 * Synthetic user-style overrides injected ahead of the real `keybindings.json`.
 * Built from {@link getDshKeyRemovals} so remaps and removals stay one catalog.
 *
 * Host shortcuts keyboard is fenced separately; this only clears VS Code defaults.
 */
export function createDshProductKeybindingOverrides(os: OperatingSystem): IUserKeybindingItem[] {
	const result: IUserKeybindingItem[] = [];

	for (const removal of getDshKeyRemovals(os)) {
		if (removal.os !== undefined && removal.os !== os) {
			continue;
		}
		const keybinding = decodeKeybinding(removal.key, os);
		if (!keybinding) {
			continue;
		}
		result.push(toOverride(keybinding, `-${removal.command}`, sourceLabel(removal.key, os)));
	}

	return result;
}

function toOverride(keybinding: Keybinding, command: string, sourceKey: string): IUserKeybindingItem {
	return {
		keybinding,
		command,
		commandArgs: undefined,
		when: undefined,
		systemWide: false,
		_sourceKey: sourceKey,
	};
}

function sourceLabel(key: number, os: OperatingSystem): string {
	return decodeKeybinding(key, os)?.chords
		.map(() => 'key')
		.join(' ') || 'key';
}

/**
 * Rewrite a user keybindings.json `key` string that still uses a legacy
 * Ctrl/Cmd+K (or previous DSH-IDE Ctrl+M) multi-chord leader.
 * Single-key bindings are left unchanged.
 */
export function migrateLegacyCtrlKChordKey(key: string): string | undefined {
	const parts = key.trim().split(/\s+/);
	if (parts.length < 2) {
		return undefined;
	}
	const first = parts[0].toLowerCase();
	let leader: string | undefined;
	if (first === 'ctrl+k') {
		leader = 'ctrl+r';
	} else if (first === 'cmd+k' || first === 'meta+k') {
		leader = 'cmd+r';
	} else if (first === 'ctrl+m') {
		leader = 'ctrl+r';
	}
	if (!leader) {
		return undefined;
	}
	return [leader, ...parts.slice(1)].join(' ');
}
