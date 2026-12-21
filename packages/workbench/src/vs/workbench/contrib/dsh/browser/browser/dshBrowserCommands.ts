/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { localize2 } from '../../../../../nls.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IEditorGroupsService } from '../../../../services/editor/common/editorGroupsService.js';
import { ViewColumn } from '../../../../../platform/editor/common/editor.js';
import { browserUrlKey } from '../../../../../platform/dsh/common/dshBrowserPolicy.js';
import { resolveDshBrowserOpenArgs } from '../../../../../platform/dsh/common/dshBrowserOpenOptions.js';
import { DshBrowserEditor } from './dshBrowserEditor.js';
import { DshBrowserEditorInput } from './dshBrowserEditorInput.js';
import {
	DSH_BROWSER_BACK_COMMAND_ID,
	DSH_BROWSER_FOCUSED_CONTEXT_KEY,
	DSH_BROWSER_FORWARD_COMMAND_ID,
	DSH_BROWSER_FOCUS_URL_COMMAND_ID,
	DSH_BROWSER_OPEN_COMMAND_ID,
	DSH_BROWSER_OPEN_EXTERNAL_COMMAND_ID,
	DSH_BROWSER_RELOAD_COMMAND_ID,
	DSH_BROWSER_STOP_COMMAND_ID,
} from './dshBrowserIds.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';

const panes = new Set<DshBrowserEditor>();
let lastActivePane: DshBrowserEditor | undefined;
let lastActiveInput: DshBrowserEditorInput | undefined;

/** Register a pane as the target of browser-focused command actions. */
export function registerDshBrowserPane(pane: DshBrowserEditor): () => void {
	panes.add(pane);
	return () => {
		panes.delete(pane);
		if (lastActivePane === pane) {
			lastActivePane = undefined;
		}
	};
}

/** Mark a pane as the active browser command target and set `browserFocused`. */
export function activateDshBrowserPane(pane: DshBrowserEditor | undefined, contextKeyService: IContextKeyService): void {
	if (pane) {
		lastActivePane = pane;
	}
	contextKeyService.createKey(DSH_BROWSER_FOCUSED_CONTEXT_KEY, pane !== undefined);
}

function currentPane(): DshBrowserEditor | undefined {
	return lastActivePane ?? [...panes][0];
}

function viewColumnFrom(value: unknown, groups: IEditorGroupsService): ViewColumn | undefined {
	if (typeof value === 'number') {
		return value as ViewColumn;
	}
	if (value === 'beside') {
		return ViewColumn.Beside;
	}
	if (value === 'active') {
		return groups.activeGroup.id;
	}
	return undefined;
}

/** Shared entry for Workbench, DSH bridge and simple-browser shims. */
export async function openDshBrowser(accessor: ServicesAccessor, arg?: unknown): Promise<void> {
	const editorService = accessor.get(IEditorService);
	const groupsService = accessor.get(IEditorGroupsService);
	const options = resolveDshBrowserOpenArgs(arg);
	const normalized = options.url;
	const reuse = options.reuse;
	const key = options.key;
	let input: DshBrowserEditorInput | undefined;
	if (key && reuse) {
		for (const group of groupsService.groups) {
			for (const candidate of group.editors) {
				if (candidate instanceof DshBrowserEditorInput && browserUrlKey(candidate.url) === key) {
					input = candidate;
					break;
				}
			}
			if (input) {
				break;
			}
		}
	}
	if (!input && !normalized) {
		input = lastActiveInput && !lastActiveInput.isDisposed() ? lastActiveInput : undefined;
	}
	if (!input) {
		input = new DshBrowserEditorInput(normalized ?? '');
	}
	lastActiveInput = input;
	let viewColumn = viewColumnFrom(options.viewColumn, groupsService);
	if (options.openToSide && viewColumn === undefined) {
		viewColumn = ViewColumn.Beside;
	}
	await editorService.openEditor(input, { pinned: true, revealIfOpened: true }, viewColumn);
}

class OpenBrowserAction extends Action2 {
	constructor() {
		super({
			id: DSH_BROWSER_OPEN_COMMAND_ID,
			title: localize2('dshBrowser.open', 'Open Browser'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	run(accessor: ServicesAccessor, arg?: unknown): Promise<void> {
		return openDshBrowser(accessor, arg);
	}
}

function browserAction(id: string, title: string, run: (pane: DshBrowserEditor) => void): void {
	registerAction2(class extends Action2 {
		constructor() {
			super({ id, title, f1: false });
		}

		run(accessor: ServicesAccessor): void {
			const pane = currentPane();
			if (pane) {
				run(pane);
			}
		}
	});
}

export function registerDshBrowserActions(): void {
	registerAction2(OpenBrowserAction);
	browserAction(DSH_BROWSER_RELOAD_COMMAND_ID, 'Reload Browser', pane => pane.reload());
	browserAction(DSH_BROWSER_FOCUS_URL_COMMAND_ID, 'Focus Browser Address', pane => pane.focusUrlInput());
	browserAction(DSH_BROWSER_BACK_COMMAND_ID, 'Browser Back', pane => pane.back());
	browserAction(DSH_BROWSER_FORWARD_COMMAND_ID, 'Browser Forward', pane => pane.forward());
	browserAction(DSH_BROWSER_STOP_COMMAND_ID, 'Stop Browser', pane => pane.stop());
	browserAction(DSH_BROWSER_OPEN_EXTERNAL_COMMAND_ID, 'Open Browser Externally', pane => pane.openExternal());
}
