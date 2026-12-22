/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { localize } from '../../../../../nls.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IDshMainService } from '../../../../../platform/dsh/common/dshProtocol.js';

/** Launch / focus DeepSeek Harness via EditorPeer — not the removed Agents window. */
export const DSH_LAUNCH_HARNESS_COMMAND_ID = 'dsh.launchHarness';
/** Legacy / Desktop client id — same Door as {@link DSH_LAUNCH_HARNESS_COMMAND_ID}. */
export const DSH_FOCUS_HARNESS_COMMAND_ID = 'dsh.focusHarness';

async function launchOrFocusHarness(accessor: ServicesAccessor): Promise<void> {
	await accessor.get(IDshMainService).launch();
}

registerAction2(class LaunchDeepSeekHarnessAction extends Action2 {
	constructor() {
		super({
			id: DSH_LAUNCH_HARNESS_COMMAND_ID,
			title: { value: localize('dsh.launchHarness', 'Launch DeepSeek Harness'), original: 'Launch DeepSeek Harness' },
			f1: true,
		});
	}

	override async run(accessor: ServicesAccessor): Promise<void> {
		await launchOrFocusHarness(accessor);
	}
});

registerAction2(class FocusDeepSeekHarnessAction extends Action2 {
	constructor() {
		super({
			id: DSH_FOCUS_HARNESS_COMMAND_ID,
			title: { value: localize('dsh.focusHarness', 'Focus DeepSeek Harness'), original: 'Focus DeepSeek Harness' },
			f1: false,
		});
	}

	override async run(accessor: ServicesAccessor): Promise<void> {
		await launchOrFocusHarness(accessor);
	}
});
