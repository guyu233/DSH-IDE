/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { EditorContextKeys } from '../../../../../editor/common/editorContextKeys.js';
import { localize2 } from '../../../../../nls.js';
import { Action2, MenuId, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { ExplorerFolderContext } from '../../../files/common/files.js';
import { TerminalContextMenuGroup } from '../../../terminal/browser/terminalMenus.js';
import {
	addDiagnosticsToSession,
	addDiffToSession,
	addFileToSession,
	addFolderToSession,
	addSelectionToSession,
	addTerminalToSession,
	FILE_SCHEME,
} from './dshAddToSession.js';

/**
 * Explicit attach (§1.1): user pins IDE facts into the DSH composer.
 *
 * Wave 4 (WB-Q6 / WB-Q24):
 * - `dsh.addToSession` is the single unified "加入当前 DSH 会话" command.
 * - The legacy `dsh.send*` ids stay registered (21 §4 #5) and share the same
 *   implementation; selection attaches as ONE line-numbered reference.
 * - File / folder → Reference Chip; Diagnostics / Diff / Terminal → atomic
 *   Chip+Quote (or Quote only when there is no path).
 *
 * Expected empty states notify (Info) instead of throwing — Action2 turns
 * throws into error toasts that look like product bugs when the user simply
 * has no selection / SCM / terminal output yet.
 */

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendSelection',
			title: localize2('dsh.sendSelection', 'Add Selection to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: [{
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 1,
				when: EditorContextKeys.hasNonEmptySelection,
			}],
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await addSelectionToSession(accessor);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFile',
			title: localize2('dsh.sendFile', 'Add File to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: [{
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 2,
				when: ContextKeyExpr.and(EditorContextKeys.hasNonEmptySelection.negate(), FILE_SCHEME),
			}, {
				id: MenuId.ExplorerContext,
				group: '5_dsh',
				order: 1,
				when: ContextKeyExpr.and(ExplorerFolderContext.negate(), FILE_SCHEME),
			}, {
				id: MenuId.EditorTitleContext,
				group: '2_dsh',
				order: 1,
				when: FILE_SCHEME,
			}],
		});
	}

	async run(accessor: ServicesAccessor, ...args: unknown[]): Promise<void> {
		await addFileToSession(accessor, ...args);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendFolder',
			title: localize2('dsh.sendFolder', 'Add Folder to DSH'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.ExplorerContext,
				group: '5_dsh',
				order: 1,
				when: ContextKeyExpr.and(ExplorerFolderContext, FILE_SCHEME),
			},
		});
	}

	async run(accessor: ServicesAccessor, ...args: unknown[]): Promise<void> {
		await addFolderToSession(accessor, ...args);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiagnostics',
			title: localize2('dsh.sendDiagnostics', 'Add Diagnostics to DSH (@Diagnostics)'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.EditorContext,
				group: '1_dsh',
				order: 3,
				when: FILE_SCHEME,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await addDiagnosticsToSession(accessor);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendDiff',
			title: localize2('dsh.sendDiff', 'Add Working Tree Diff to DSH (@Diff)'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await addDiffToSession(accessor);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.sendTerminal',
			title: localize2('dsh.sendTerminal', 'Add Terminal Output to DSH (@Terminal)'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			menu: {
				id: MenuId.TerminalInstanceContext,
				group: TerminalContextMenuGroup.Chat,
				order: 1,
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await addTerminalToSession(accessor);
	}
});
