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

registerAction2(class LaunchDeepSeekHarnessAction extends Action2 {
	constructor() {
		super({
			id: DSH_LAUNCH_HARNESS_COMMAND_ID,
			title: { value: localize('dsh.launchHarness', 'Launch DeepSeek Harness'), original: 'Launch DeepSeek Harness' },
			f1: true,
		});
	}

	override async run(accessor: ServicesAccessor): Promise<void> {
		await accessor.get(IDshMainService).launch();
	}
});
